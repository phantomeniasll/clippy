import path from "path";

import { HfFile, HuggingFaceOption } from "../models";
import { getHuggingFaceToken } from "./hf-cache";

type TreeEntry = {
  type?: string;
  path?: string;
  size?: number;
  oid?: string;
  lfs?: { oid?: string; size?: number };
};

type ParsedSource = {
  repo: string;
  revision: string;
  requestedQuant?: string;
  directPath?: string;
};

const HUGGING_FACE_HOSTS = new Set([
  "huggingface.co",
  "www.huggingface.co",
  "hf.co",
]);
const SPLIT_PATTERN = /-(\d{5})-of-(\d{5})\.gguf$/i;

/**
 * Turns a pasted repository name, repository link, `owner/repo:quant`, or a
 * direct GGUF link into downloadable quants. Split GGUFs become one option,
 * and a matching MTP or DSpark drafter in the repository is attached.
 */
export async function resolveHuggingFaceSource(
  source: string,
): Promise<HuggingFaceOption[]> {
  const parsed = parseHuggingFaceSource(source);
  const commit = await getCommit(parsed.repo, parsed.revision);
  const tree = await getTree(parsed.repo, commit);
  const files = tree.flatMap((entry): HfFile[] => {
    if (entry.type !== "file" || !entry.path) return [];
    return [
      {
        repo: parsed.repo,
        revision: commit,
        path: entry.path,
        size: entry.lfs?.size ?? entry.size ?? 0,
        sha256: entry.lfs?.oid,
      },
    ];
  });

  const drafter = pickDrafter(files);
  const groups = new Map<string, HfFile[]>();
  for (const file of files) {
    // .gguf_file is Unsloth's "hidden from scanners" suffix; only accept it
    // when the user linked that exact file.
    const runnable =
      isRunnableGguf(file.path) ||
      (file.path === parsed.directPath && /\.gguf_file$/i.test(file.path));
    if (!runnable) continue;
    const key = file.path.replace(SPLIT_PATTERN, "");
    groups.set(key, [...(groups.get(key) || []), file]);
  }

  const options: HuggingFaceOption[] = [];
  for (const [key, parts] of groups) {
    parts.sort((left, right) => left.path.localeCompare(right.path));
    const split = parts[0].path.match(SPLIT_PATTERN);
    if (split && parts.length !== Number(split[2])) continue;
    if (parts.some((part) => !part.sha256)) continue;
    if (
      parsed.directPath &&
      !parts.some((part) => part.path === parsed.directPath)
    ) {
      continue;
    }
    if (
      parsed.requestedQuant &&
      !normalize(key).includes(normalize(parsed.requestedQuant))
    ) {
      continue;
    }

    const size = parts.reduce((total, part) => total + part.size, 0);
    const name = path.posix.basename(key).replace(/\.gguf(_file)?$/i, "");
    options.push({
      key,
      label: parts.length > 1 ? `${name} (${parts.length} parts)` : name,
      repo: parsed.repo,
      files: parts,
      drafter,
      size,
    });
  }

  if (options.length === 0) {
    const suffix = parsed.requestedQuant
      ? ` matching "${parsed.requestedQuant}"`
      : "";
    throw new Error(`No runnable GGUF models${suffix} were found.`);
  }
  return options.sort((left, right) => left.size - right.size);
}

/** Checks an option that came back from the renderer before downloading. */
export function validateHuggingFaceOption(
  option: HuggingFaceOption,
): HuggingFaceOption {
  const valid = (file: HfFile) =>
    file.repo === option.repo &&
    /^[0-9a-f]{40}$/.test(file.revision) &&
    /^[0-9a-f]{64}$/.test(file.sha256 || "") &&
    !file.path.split("/").includes("..") &&
    /\.gguf(_file)?$/i.test(file.path);
  if (!/^[\w.-]+\/[\w.-]+$/.test(option.repo)) {
    throw new Error("Invalid Hugging Face repository");
  }
  if (option.files.length === 0 || !option.files.every(valid)) {
    throw new Error("Select a valid Hugging Face GGUF file");
  }
  if (option.drafter && !valid(option.drafter)) {
    throw new Error("Invalid drafter file");
  }
  return option;
}

/** Fills in the commit and checksum for a file known only by its path. */
export async function resolveFileMetadata(file: HfFile): Promise<HfFile> {
  const commit = /^[0-9a-f]{40}$/.test(file.revision)
    ? file.revision
    : await getCommit(file.repo, file.revision);
  const directory = path.posix.dirname(file.path);
  const tree = await getTree(
    file.repo,
    commit,
    directory === "." ? "" : directory,
  );
  const entry = tree.find((item) => item.path === file.path);
  if (!entry?.lfs?.oid || !/^[0-9a-f]{64}$/.test(entry.lfs.oid)) {
    throw new Error(`Could not find ${file.path} in ${file.repo}`);
  }
  return {
    ...file,
    revision: commit,
    size: entry.lfs.size ?? entry.size ?? file.size,
    sha256: entry.lfs.oid,
  };
}

function pickDrafter(files: HfFile[]): HfFile | undefined {
  const candidates = files.filter((file) => {
    const name = path.posix.basename(file.path).toLowerCase();
    return (
      /^(mtp|dspark)-.*\.gguf(_file)?$/.test(name) &&
      !/bf16|f16|f32/.test(name) &&
      Boolean(file.sha256)
    );
  });
  // Prefer the Q8_0 head Unsloth recommends, then the smallest one.
  return (
    candidates.find((file) => /q8_0/i.test(file.path)) ||
    candidates.sort((left, right) => left.size - right.size)[0]
  );
}

async function hubApi<T>(apiPath: string): Promise<T> {
  const token = getHuggingFaceToken();
  const response = await fetch(`https://huggingface.co/api/${apiPath}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const body = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      body.error || `Hugging Face returned HTTP ${response.status}`,
    );
  }
  return body;
}

async function getCommit(repo: string, revision: string): Promise<string> {
  const body = await hubApi<{ sha?: string }>(
    `models/${repo}/revision/${encodeURIComponent(revision)}`,
  );
  if (!body.sha || !/^[0-9a-f]{40}$/.test(body.sha)) {
    throw new Error(`Could not resolve ${repo}@${revision}`);
  }
  return body.sha;
}

async function getTree(
  repo: string,
  commit: string,
  directory = "",
): Promise<TreeEntry[]> {
  const suffix = directory
    ? `/${directory.split("/").map(encodeURIComponent).join("/")}`
    : "";
  return hubApi<TreeEntry[]>(
    `models/${repo}/tree/${commit}${suffix}?recursive=true`,
  );
}

function parseHuggingFaceSource(source: string): ParsedSource {
  let input = source.trim();
  if (!input) throw new Error("Enter a Hugging Face repository or link");

  if (
    !/^https?:\/\//i.test(input) &&
    /^(?:www\.)?(?:huggingface\.co|hf\.co)\//i.test(input)
  ) {
    input = `https://${input}`;
  }

  if (/^https?:\/\//i.test(input)) {
    const url = new URL(input);
    if (!HUGGING_FACE_HOSTS.has(url.hostname.toLowerCase())) {
      throw new Error("Only huggingface.co model links are supported");
    }

    const parts = url.pathname
      .split("/")
      .filter(Boolean)
      .map((part) => decodeURIComponent(part));
    if (parts.length < 2) {
      throw new Error("The Hugging Face link is missing owner/repository");
    }

    const repo = `${parts[0]}/${parts[1]}`;
    const action = parts[2];
    if ((action === "blob" || action === "resolve") && parts.length >= 5) {
      const directPath = parts.slice(4).join("/");
      if (!/\.gguf(_file)?$/i.test(directPath)) {
        throw new Error("The Hugging Face file must be a GGUF model");
      }
      return { repo, revision: parts[3], directPath };
    }
    if (action === "tree" && parts[3]) {
      return { repo, revision: parts[3] };
    }
    return { repo, revision: "main" };
  }

  const match = input.match(/^([\w.-]+)\/([\w.-]+)(?::(.+))?$/);
  if (!match) {
    throw new Error(
      "Use owner/repository, owner/repository:quant, or a Hugging Face link",
    );
  }
  return {
    repo: `${match[1]}/${match[2]}`,
    revision: "main",
    requestedQuant: match[3],
  };
}

function isRunnableGguf(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const name = path.posix.basename(lower);
  return (
    lower.endsWith(".gguf") &&
    !name.includes("mmproj") &&
    !name.includes("imatrix") &&
    !/^(mtp|dspark)-/.test(name) &&
    !lower.split("/").includes("mtp")
  );
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
