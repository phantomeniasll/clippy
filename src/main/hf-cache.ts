import { app } from "electron";
import { createHash } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";

import { HfFile } from "../models";
import { getLogger } from "./logger";

/**
 * Reads and writes the standard Hugging Face hub cache layout:
 *
 *   <hub>/models--<owner>--<name>/blobs/<sha256>
 *   <hub>/models--<owner>--<name>/snapshots/<commit>/<path> -> ../../blobs/<sha256>
 *
 * llama.cpp (`llama-server -hf`) and huggingface_hub use the same layout and
 * the same directory resolution, so downloads are shared between them.
 */

const HF_ENDPOINT = "https://huggingface.co";
const MAX_ATTEMPTS = 6;

export function getHubCacheDir(): string {
  const env = process.env;
  if (env.LLAMA_CACHE) return env.LLAMA_CACHE;
  if (env.HF_HUB_CACHE) return env.HF_HUB_CACHE;
  if (env.HUGGINGFACE_HUB_CACHE) return env.HUGGINGFACE_HUB_CACHE;
  if (env.HF_HOME) return path.join(env.HF_HOME, "hub");
  if (env.XDG_CACHE_HOME) {
    return path.join(env.XDG_CACHE_HOME, "huggingface", "hub");
  }
  return path.join(os.homedir(), ".cache", "huggingface", "hub");
}

/** Clippy's pre-hub-cache download folder. Files there are still used. */
export function getLegacyModelsDir(): string {
  return path.join(app.getPath("userData"), "models");
}

const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;
const COMMIT_PATTERN = /^[0-9a-f]{40}$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/**
 * Repository names, commits, hashes and file paths come from the catalog,
 * the stored model list or the Hugging Face API. Validate them before they
 * become file system paths so nothing can point outside the hub cache.
 */
function assertSafeFile(file: HfFile) {
  const parts = file.path.split("/");
  if (
    !REPO_PATTERN.test(file.repo) ||
    file.repo.split("/").some((part) => part === "." || part === "..") ||
    !COMMIT_PATTERN.test(file.revision) ||
    (file.sha256 !== undefined && !SHA256_PATTERN.test(file.sha256)) ||
    path.posix.isAbsolute(file.path) ||
    parts.some((part) => part === "" || part === "." || part === "..")
  ) {
    throw new Error(
      `Refusing unsafe model file reference: ${file.repo}/${file.path}`,
    );
  }
}

function getRepoDir(repo: string): string {
  return path.join(getHubCacheDir(), `models--${repo.replace("/", "--")}`);
}

function getSnapshotPath(file: HfFile, revision = file.revision): string {
  assertSafeFile(file);
  if (!COMMIT_PATTERN.test(revision)) {
    throw new Error(`Invalid snapshot revision: ${revision}`);
  }
  return path.join(getRepoDir(file.repo), "snapshots", revision, file.path);
}

function getBlobPath(file: HfFile): string | undefined {
  assertSafeFile(file);
  if (!file.sha256) return undefined;
  return path.join(getRepoDir(file.repo), "blobs", file.sha256);
}

/** Snapshot folders on disk, ignoring anything that is not a commit. */
function listSnapshotRevisions(file: HfFile): string[] {
  try {
    return fs
      .readdirSync(path.join(getRepoDir(file.repo), "snapshots"))
      .filter((revision) => COMMIT_PATTERN.test(revision));
  } catch {
    return [];
  }
}

function getLegacyPath(file: HfFile): string {
  return path.join(
    getLegacyModelsDir(),
    path.basename(file.path).replace(/\.gguf_file$/, ".gguf"),
  );
}

function hasExpectedSize(filePath: string, size: number): boolean {
  try {
    const stats = fs.statSync(filePath);
    return stats.isFile() && (!size || stats.size === size);
  } catch {
    return false;
  }
}

/**
 * Returns a complete local copy of the file, preferring the pinned snapshot,
 * then any other snapshot of the repository, then Clippy's legacy folder.
 */
export function findCachedFile(file: HfFile): string | undefined {
  try {
    assertSafeFile(file);
  } catch {
    // Not resolved to a commit yet, or unsafe: nothing usable on disk.
    return undefined;
  }

  const pinned = getSnapshotPath(file);
  if (hasExpectedSize(pinned, file.size)) return pinned;

  for (const revision of listSnapshotRevisions(file)) {
    const candidate = getSnapshotPath(file, revision);
    if (hasExpectedSize(candidate, file.size)) return candidate;
  }

  const blob = getBlobPath(file);
  if (blob && hasExpectedSize(blob, file.size)) {
    linkSnapshot(file, blob);
    return pinned;
  }

  const legacy = getLegacyPath(file);
  if (hasExpectedSize(legacy, file.size)) return legacy;
  return undefined;
}

export function getPartialBytes(file: HfFile): number {
  try {
    const blob = getBlobPath(file);
    return blob ? fs.statSync(`${blob}.incomplete`).size : 0;
  } catch {
    return 0;
  }
}

function linkSnapshot(file: HfFile, blobPath: string) {
  const snapshotPath = getSnapshotPath(file);
  fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
  try {
    fs.unlinkSync(snapshotPath);
  } catch {
    // Nothing to replace.
  }
  fs.symlinkSync(
    path.relative(path.dirname(snapshotPath), blobPath),
    snapshotPath,
  );

  // Let offline tools (llama-server -hf --offline, huggingface_hub) resolve
  // "main" to this snapshot. An existing ref from another tool wins.
  const mainRef = path.join(getRepoDir(file.repo), "refs", "main");
  if (!fs.existsSync(mainRef)) {
    fs.mkdirSync(path.dirname(mainRef), { recursive: true });
    fs.writeFileSync(mainRef, file.revision);
  }
}

export interface DownloadCallbacks {
  signal: AbortSignal;
  onProgress: (receivedBytes: number) => void;
}

/**
 * Downloads one file into the hub cache. Partial data is kept in
 * blobs/<sha256>.incomplete (the huggingface_hub convention) and resumed with
 * an HTTP range request; the finished blob is verified against its sha256.
 */
export async function downloadToCache(
  file: HfFile,
  callbacks: DownloadCallbacks,
): Promise<string> {
  // Fail fast on bad references instead of retrying them.
  assertSafeFile(file);
  const existing = findCachedFile(file);
  if (existing) return existing;
  if (!file.sha256) throw new Error(`Missing checksum for ${file.path}`);

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await downloadOnce(file, callbacks);
    } catch (error) {
      if (callbacks.signal.aborted || error instanceof ChecksumError) {
        throw error;
      }
      lastError = error;
      getLogger().warn(
        `Download of ${file.repo}/${file.path} failed (attempt ${attempt}/${MAX_ATTEMPTS})`,
        error,
      );
      await sleep(Math.min(30_000, 1000 * 2 ** attempt), callbacks.signal);
    }
  }
  throw lastError;
}

class ChecksumError extends Error {}

async function downloadOnce(
  file: HfFile,
  { signal, onProgress }: DownloadCallbacks,
): Promise<string> {
  const blobPath = getBlobPath(file)!;
  const partialPath = `${blobPath}.incomplete`;
  fs.mkdirSync(path.dirname(blobPath), { recursive: true });

  let start = 0;
  try {
    start = fs.statSync(partialPath).size;
  } catch {
    start = 0;
  }
  if (file.size && start > file.size) start = 0;

  const hash = createHash("sha256");
  if (start > 0 && start === file.size) {
    await hashExisting(partialPath, hash, signal);
    return finishBlob(file, partialPath, blobPath, hash);
  }

  const headers: Record<string, string> = {};
  if (start > 0) headers.Range = `bytes=${start}-`;
  const token = getHuggingFaceToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(getResolveUrl(file), { headers, signal });
  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Hugging Face refused access to ${file.repo} (HTTP ${response.status}). Gated models need a token in ~/.cache/huggingface/token or HF_TOKEN.`,
    );
  }
  if (!response.ok || !response.body) {
    throw new Error(`Hugging Face returned HTTP ${response.status}`);
  }
  if (start > 0 && response.status !== 206) {
    // The server ignored the range; start over.
    start = 0;
  }
  if (start > 0) await hashExisting(partialPath, hash, signal);

  const output = fs.createWriteStream(partialPath, {
    flags: start > 0 ? "a" : "w",
  });
  let received = start;
  onProgress(received);

  try {
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      hash.update(chunk);
      received += chunk.length;
      if (!output.write(chunk)) {
        await new Promise<void>((resolve) => output.once("drain", resolve));
      }
      onProgress(received);
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      output.end((error?: Error | null) => (error ? reject(error) : resolve())),
    );
  }

  if (file.size && received !== file.size) {
    throw new Error(
      `Download ended early (${received} of ${file.size} bytes); it will resume`,
    );
  }
  return finishBlob(file, partialPath, blobPath, hash);
}

function finishBlob(
  file: HfFile,
  partialPath: string,
  blobPath: string,
  hash: ReturnType<typeof createHash>,
): string {
  const digest = hash.digest("hex");
  if (digest !== file.sha256) {
    fs.rmSync(partialPath, { force: true });
    throw new ChecksumError(
      `Checksum mismatch for ${file.path}. The damaged download was removed; try again.`,
    );
  }
  fs.renameSync(partialPath, blobPath);
  linkSnapshot(file, blobPath);
  return getSnapshotPath(file);
}

async function hashExisting(
  filePath: string,
  hash: ReturnType<typeof createHash>,
  signal: AbortSignal,
) {
  const stream = fs.createReadStream(filePath, {
    highWaterMark: 8 * 1024 * 1024,
  });
  for await (const chunk of stream) {
    if (signal.aborted) {
      stream.destroy();
      throw signal.reason ?? new Error("Download cancelled");
    }
    hash.update(chunk as Buffer);
  }
}

/**
 * Deletes a file Clippy downloaded: its snapshot link, its blob (unless
 * another snapshot still points at it), partial data and any legacy copy.
 */
export function deleteCachedFile(file: HfFile) {
  const blob = getBlobPath(file);
  const snapshotsDir = path.join(getRepoDir(file.repo), "snapshots");

  for (const revision of listSnapshotRevisions(file)) {
    const snapshotPath = getSnapshotPath(file, revision);
    let stats: fs.Stats;
    try {
      stats = fs.lstatSync(snapshotPath);
    } catch {
      continue;
    }
    if (stats.isSymbolicLink()) {
      const target = path.resolve(
        path.dirname(snapshotPath),
        fs.readlinkSync(snapshotPath),
      );
      if (!blob || target === blob) fs.rmSync(snapshotPath, { force: true });
    } else if (hasExpectedSize(snapshotPath, file.size)) {
      fs.rmSync(snapshotPath, { force: true });
    }
  }

  if (
    blob &&
    !(fs.existsSync(snapshotsDir) && isBlobReferenced(snapshotsDir, blob))
  ) {
    fs.rmSync(blob, { force: true });
    fs.rmSync(`${blob}.incomplete`, { force: true });
  }
  fs.rmSync(getLegacyPath(file), { force: true });
}

function isBlobReferenced(directory: string, blob: string): boolean {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (isBlobReferenced(entryPath, blob)) return true;
    } else if (entry.isSymbolicLink()) {
      const target = path.resolve(directory, fs.readlinkSync(entryPath));
      if (target === blob) return true;
    }
  }
  return false;
}

export function getResolveUrl(file: HfFile): string {
  const encodedPath = file.path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `${HF_ENDPOINT}/${file.repo}/resolve/${encodeURIComponent(file.revision)}/${encodedPath}`;
}

export function getHuggingFaceToken(): string | undefined {
  if (process.env.HF_TOKEN) return process.env.HF_TOKEN.trim();
  const home =
    process.env.HF_HOME || path.join(os.homedir(), ".cache", "huggingface");
  try {
    return (
      fs.readFileSync(path.join(home, "token"), "utf8").trim() || undefined
    );
  } catch {
    return undefined;
  }
}

async function sleep(ms: number, signal: AbortSignal) {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new Error("Download cancelled"));
      },
      { once: true },
    );
  });
}
