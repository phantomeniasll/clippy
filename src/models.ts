/**
 * Model types shared by the main process and the renderer.
 *
 * Every model runs on llama-server. Catalog and Hugging Face models are
 * stored in the standard Hugging Face hub cache, so other tools on the
 * system (llama-server -hf, huggingface-cli, …) see the same files.
 */

export type RuntimePreset =
  | "qwen4"
  | "qwen3.8"
  | "qwen3.6"
  | "gemma4"
  | "inkling2"
  | "generic";

/** Speculative decoding method. MTP is embedded unless a drafter is set. */
export type SpeculativeKind = "mtp" | "dspark";

/** A file in a Hugging Face model repository. Sizes are in bytes. */
export interface HfFile {
  repo: string;
  /** Commit hash. Snapshot folders in the hub cache are named after it. */
  revision: string;
  path: string;
  size: number;
  sha256?: string;
}

export interface CatalogQuant {
  id: string;
  label?: string;
  /** Model files in load order. Split GGUFs list every part. */
  files: HfFile[];
  /** Overrides the family drafter (for example a QAT build's own head). */
  drafter?: HfFile;
  note?: string;
}

/** Qwen4's swappable per-layer n-gram ("engram") tables. */
export interface NgramTable {
  id: string;
  file: HfFile;
  /** Quants whose second split file already contains this table. */
  bundledWith: string[];
}

export interface CatalogFamily {
  id: string;
  name: string;
  company: string;
  description: string;
  homepage: string;
  preset: RuntimePreset;
  speculative: SpeculativeKind;
  draftTokens: number;
  defaultQuant: string;
  quants: CatalogQuant[];
  ngramTables?: NgramTable[];
}

export interface DownloadProgress {
  state: "progressing" | "error";
  receivedBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  /** Which file is being fetched, e.g. "part 1/2" or "drafter". */
  label?: string;
  error?: string;
}

export interface ManagedModel {
  id: string;
  name: string;
  source: "catalog" | "huggingface" | "file";
  company?: string;
  description?: string;
  homepage?: string;
  familyId?: string;
  quant?: string;
  /** Selected Qwen4 n-gram table when it replaces the bundled one. */
  ngramTableId?: string;

  /** Hugging Face files (catalog and huggingface sources). */
  files: HfFile[];
  drafter?: HfFile;
  ngramTable?: HfFile;
  /** Local files (file source), in load order. */
  localPaths?: string[];
  localDrafterPath?: string;

  preset: RuntimePreset;
  architecture?: string;
  speculative?: SpeculativeKind;
  speculativeEnabled: boolean;
  draftTokens?: number;
  /** Total download/disk size in bytes. */
  size: number;

  // Derived by the main process from the file system; never trusted on load.
  downloaded: boolean;
  resolvedPaths?: string[];
  resolvedDrafterPath?: string;
  resolvedNgramPath?: string;
  /** Bytes already on disk in resumable partial downloads. */
  partialBytes?: number;
  download?: DownloadProgress;
}

export type ModelState = Record<string, ManagedModel>;

/** A selectable quant from a pasted Hugging Face repository or link. */
export interface HuggingFaceOption {
  key: string;
  label: string;
  repo: string;
  files: HfFile[];
  drafter?: HfFile;
  size: number;
}

export function catalogModelId(
  familyId: string,
  quantId: string,
  ngramTableId?: string,
): string {
  return `catalog:${familyId}:${quantId}${ngramTableId ? `+${ngramTableId}` : ""}`;
}

export function presetForArchitecture(architecture?: string): RuntimePreset {
  switch (architecture) {
    case "qwen4exp":
      return "qwen4";
    case "qwen35":
      return "qwen3.8";
    case "qwen35moe":
      return "qwen3.6";
    case "gemma4":
      return "gemma4";
    case "inkling2":
    case "inkling2_loop":
      return "inkling2";
    default:
      return "generic";
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "size unknown";
  if (bytes < 1e9) return `${Math.round(bytes / 1e6).toLocaleString()} MB`;
  return `${(bytes / 1e9).toFixed(1)} GB`;
}

export type MemoryFit = "fits" | "tight" | "too-big";

/**
 * Rough working-set estimate for an APU that shares system RAM with the GPU.
 * Qwen4's n-gram table is memory-mapped on the CPU and only touched rows are
 * paged in, so it counts for a fraction of its size.
 */
export function estimateMemoryBytes(
  files: HfFile[],
  options: { drafter?: HfFile; preset?: RuntimePreset; ngramTable?: HfFile },
): number {
  const ngramFiles =
    options.preset === "qwen4"
      ? options.ngramTable
        ? [options.ngramTable]
        : files.slice(1)
      : [];
  const resident = files
    .filter((file) => !ngramFiles.includes(file))
    .reduce((total, file) => total + file.size, 0);
  const ngram = ngramFiles.reduce((total, file) => total + file.size, 0);
  const overhead = 1.5e9;
  return resident + ngram * 0.15 + (options.drafter?.size || 0) + overhead;
}

export function getMemoryFit(
  requiredBytes: number,
  totalMemoryBytes: number,
): MemoryFit {
  if (!totalMemoryBytes) return "fits";
  // Leave room for the desktop, Electron and the browser.
  if (requiredBytes <= totalMemoryBytes * 0.75) return "fits";
  if (requiredBytes <= totalMemoryBytes * 0.9) return "tight";
  return "too-big";
}

export const MEMORY_FIT_LABELS: Record<MemoryFit, string> = {
  fits: "✅ fits",
  tight: "⚠ tight",
  "too-big": "❌ too big",
};
