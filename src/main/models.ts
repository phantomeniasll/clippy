import { BrowserWindow, dialog } from "electron";
import fs from "fs";
import path from "path";

import { MODEL_CATALOG } from "../catalog";
import {
  catalogModelId,
  DownloadProgress,
  HfFile,
  HuggingFaceOption,
  ManagedModel,
  ModelState,
  presetForArchitecture,
  RuntimePreset,
  SpeculativeKind,
} from "../models";
import { describeGguf } from "./gguf";
import {
  deleteCachedFile,
  downloadToCache,
  findCachedFile,
  getLegacyModelsDir,
  getPartialBytes,
} from "./hf-cache";
import {
  resolveFileMetadata,
  resolveHuggingFaceSource,
  validateHuggingFaceOption,
} from "./huggingface";
import { getLogger } from "./logger";
import { getStateManager } from "./state";

const PROGRESS_INTERVAL_MS = 500;
const SPLIT_PATTERN = /-(\d{5})-of-(\d{5})\.gguf$/i;

const DEFAULT_DRAFT_TOKENS: Record<RuntimePreset, number> = {
  // Unsloth measured draft depth 2 fastest for Qwen4; 3 and 4 were slower.
  qwen4: 2,
  "qwen3.8": 2,
  "qwen3.6": 2,
  gemma4: 4,
  inkling2: 5,
  generic: 2,
};

interface ActiveDownload {
  controller: AbortController;
  progress: DownloadProgress;
  lastPublished: number;
  lastBytes: number;
}

class ModelManager {
  private downloads = new Map<string, ActiveDownload>();
  private downloadErrors = new Map<string, string>();
  /** In-flight blob downloads by sha256, shared between models. */
  private inflight = new Map<string, Promise<string>>();

  private get models(): ModelState {
    return getStateManager().store.get("models") || {};
  }

  private set models(models: ModelState) {
    getStateManager().store.set("models", models);
  }

  public getModelById(id: string): ManagedModel | undefined {
    return this.models[id];
  }

  /** Recomputes file-system derived fields and publishes them. */
  public refresh(ids?: string[]) {
    const models = { ...this.models };
    for (const id of ids ?? Object.keys(models)) {
      if (models[id]) models[id] = this.withDiskState(models[id]);
    }
    this.models = models;
  }

  private withDiskState(model: ManagedModel): ManagedModel {
    const next: ManagedModel = { ...model };

    if (model.source === "file") {
      const paths = model.localPaths || [];
      const present = paths.length > 0 && paths.every((p) => fs.existsSync(p));
      next.downloaded = present;
      next.resolvedPaths = present ? paths : undefined;
      next.resolvedDrafterPath =
        model.localDrafterPath && fs.existsSync(model.localDrafterPath)
          ? model.localDrafterPath
          : undefined;
      next.partialBytes = 0;
    } else {
      const resolved = model.files.map((file) => findCachedFile(file));
      const drafter = model.drafter && findCachedFile(model.drafter);
      const ngram = model.ngramTable && findCachedFile(model.ngramTable);
      next.downloaded =
        resolved.length > 0 &&
        resolved.every(Boolean) &&
        (!model.drafter || Boolean(drafter)) &&
        (!model.ngramTable || Boolean(ngram));
      next.resolvedPaths = next.downloaded ? (resolved as string[]) : undefined;
      next.resolvedDrafterPath = drafter || undefined;
      next.resolvedNgramPath = ngram || undefined;

      const all = [...model.files, model.ngramTable, model.drafter].filter(
        (file): file is HfFile => Boolean(file),
      );
      next.partialBytes = next.downloaded
        ? 0
        : all.reduce(
            (total, file) =>
              total +
              (findCachedFile(file) ? file.size : getPartialBytes(file)),
            0,
          );
    }

    const active = this.downloads.get(model.id);
    const error = this.downloadErrors.get(model.id);
    next.download = active
      ? { ...active.progress }
      : error
        ? {
            state: "error",
            error,
            receivedBytes: 0,
            totalBytes: model.size,
            bytesPerSecond: 0,
          }
        : undefined;
    return next;
  }

  private putModel(model: ManagedModel) {
    this.models = { ...this.models, [model.id]: this.withDiskState(model) };
  }

  /**
   * Returns the id of the catalog model for a family/quant (and optional
   * Qwen4 n-gram table), creating its entry on first use.
   */
  public ensureCatalogModel(
    familyId: string,
    quantId: string,
    ngramTableId?: string,
  ): string {
    const family = MODEL_CATALOG.find((item) => item.id === familyId);
    const quant = family?.quants.find((item) => item.id === quantId);
    if (!family || !quant) {
      throw new Error(`Unknown catalog model ${familyId}:${quantId}`);
    }

    let table = ngramTableId
      ? family.ngramTables?.find((item) => item.id === ngramTableId)
      : undefined;
    if (table?.bundledWith.includes(quant.id)) table = undefined;

    const id = catalogModelId(family.id, quant.id, table?.id);
    if (this.models[id]) return id;

    // With a replacement table, the quant's own table file (part 2) is
    // skipped and the chosen one is passed to llama-server with --ple.
    const files = table ? quant.files.slice(0, 1) : quant.files;
    const size = [...files, quant.drafter, table?.file]
      .filter((file): file is HfFile => Boolean(file))
      .reduce((total, file) => total + file.size, 0);
    const settings = getStateManager().store.get("settings");

    this.putModel({
      id,
      name: `${family.name} · ${quant.label || quant.id}${table ? ` + ${table.id} n-grams` : ""}`,
      source: "catalog",
      company: family.company,
      description: family.description,
      homepage: family.homepage,
      familyId: family.id,
      quant: quant.id,
      ngramTableId: table?.id,
      files,
      drafter: quant.drafter,
      ngramTable: table?.file,
      preset: family.preset,
      speculative: family.speculative,
      speculativeEnabled: settings.useMtp !== false,
      draftTokens: family.draftTokens,
      size,
      downloaded: false,
    });
    return id;
  }

  public setSpeculativeEnabled(id: string, enabled: boolean) {
    const model = this.models[id];
    if (!model) throw new Error(`Model not found: ${id}`);
    this.putModel({ ...model, speculativeEnabled: enabled });
  }

  /** Starts (or resumes) downloading every file a model needs. */
  public async downloadModel(id: string) {
    const model = this.models[id];
    if (!model) throw new Error(`Model not found: ${id}`);
    if (model.source === "file") return;
    if (this.downloads.has(id)) return;

    const queue: Array<{
      file: HfFile;
      label: string;
      key: "files" | "drafter" | "ngramTable";
      index: number;
    }> = [
      ...model.files.map((file, index) => ({
        file,
        label:
          model.files.length > 1
            ? `part ${index + 1}/${model.files.length}`
            : "model",
        key: "files" as const,
        index,
      })),
      ...(model.ngramTable
        ? [
            {
              file: model.ngramTable,
              label: "n-gram table",
              key: "ngramTable" as const,
              index: 0,
            },
          ]
        : []),
      ...(model.drafter
        ? [
            {
              file: model.drafter,
              label: "drafter",
              key: "drafter" as const,
              index: 0,
            },
          ]
        : []),
    ];

    const controller = new AbortController();
    const active: ActiveDownload = {
      controller,
      progress: {
        state: "progressing",
        receivedBytes: 0,
        totalBytes: model.size,
        bytesPerSecond: 0,
        label: queue[0]?.label,
      },
      lastPublished: 0,
      lastBytes: 0,
    };
    this.downloads.set(id, active);
    this.downloadErrors.delete(id);
    this.refresh([id]);

    let completed = false;
    try {
      let done = 0;
      for (const item of queue) {
        let file = item.file;
        if (!file.sha256) {
          file = await resolveFileMetadata(file);
          this.updateFile(id, item.key, item.index, file);
        }
        active.progress.label = item.label;
        await this.downloadShared(file, controller.signal, (bytes) =>
          this.onProgress(id, done + bytes),
        );
        done += file.size;
        this.onProgress(id, done, true);
      }
      completed = true;
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof Error ? error.message : String(error);
        getLogger().error(`Download failed for ${id}`, error);
        this.downloadErrors.set(id, message);
      }
    } finally {
      this.downloads.delete(id);
      if (completed) this.inspectDownloadedModel(id);
      this.refresh([id]);
    }
  }

  private downloadShared(
    file: HfFile,
    signal: AbortSignal,
    onProgress: (bytes: number) => void,
  ): Promise<string> {
    const key = file.sha256!;
    const existing = this.inflight.get(key);
    if (existing) return existing;

    const promise = downloadToCache(file, { signal, onProgress }).finally(() =>
      this.inflight.delete(key),
    );
    this.inflight.set(key, promise);
    return promise;
  }

  private updateFile(
    id: string,
    key: "files" | "drafter" | "ngramTable",
    index: number,
    file: HfFile,
  ) {
    const model = this.models[id];
    if (!model) return;
    if (key === "files") {
      const files = [...model.files];
      files[index] = file;
      this.putModel({ ...model, files });
    } else {
      this.putModel({ ...model, [key]: file });
    }
  }

  private onProgress(id: string, receivedBytes: number, force = false) {
    const active = this.downloads.get(id);
    if (!active) return;
    active.progress.receivedBytes = receivedBytes;

    const now = Date.now();
    const elapsed = now - active.lastPublished;
    if (!force && elapsed < PROGRESS_INTERVAL_MS) return;

    if (active.lastPublished && elapsed > 0) {
      const instant = ((receivedBytes - active.lastBytes) * 1000) / elapsed;
      active.progress.bytesPerSecond =
        active.progress.bytesPerSecond * 0.7 + Math.max(0, instant) * 0.3;
    }
    active.lastPublished = now;
    active.lastBytes = receivedBytes;

    const model = this.models[id];
    if (model) {
      this.models = {
        ...this.models,
        [id]: { ...model, download: { ...active.progress } },
      };
    }
  }

  /**
   * Reads the GGUF header of a finished Hugging Face download to pick the
   * runtime preset and detect an embedded MTP head.
   */
  private inspectDownloadedModel(id: string) {
    const model = this.withDiskState(this.models[id]);
    if (model.source !== "huggingface" || !model.resolvedPaths?.[0]) return;
    try {
      const info = describeGguf(model.resolvedPaths[0]);
      const preset = presetForArchitecture(info.architecture);
      this.putModel({
        ...model,
        architecture: info.architecture,
        preset,
        speculative: detectSpeculative(info.mtpLayers, model.drafter?.path),
        draftTokens: DEFAULT_DRAFT_TOKENS[preset],
      });
    } catch (error) {
      getLogger().warn(`Could not read GGUF header for ${id}`, error);
    }
  }

  public cancelDownload(id: string) {
    this.downloads.get(id)?.controller.abort(new Error("Download cancelled"));
  }

  /** Deletes a downloaded model's files. Imported files are never deleted. */
  public async deleteModel(id: string) {
    const model = this.models[id];
    if (!model) return false;
    this.cancelDownload(id);
    this.downloadErrors.delete(id);

    if (model.source !== "file") {
      const keep = new Set<string>();
      for (const other of Object.values(this.models)) {
        if (other.id === id) continue;
        for (const file of [...other.files, other.drafter, other.ngramTable]) {
          if (file?.sha256) keep.add(file.sha256);
        }
      }
      for (const file of [model.drafter, model.ngramTable, ...model.files]) {
        if (!file || (file.sha256 && keep.has(file.sha256))) continue;
        try {
          deleteCachedFile(file);
        } catch (error) {
          getLogger().error(`Could not delete ${file.path}`, error);
          this.refresh([id]);
          return false;
        }
      }
    }

    this.removeModel(id);
    return true;
  }

  /** Removes a model from Clippy's list without touching its files. */
  public removeModel(id: string) {
    this.cancelDownload(id);
    const models = { ...this.models };
    delete models[id];
    this.models = models;
  }

  public async deleteAllModels() {
    for (const model of Object.values(this.models)) {
      if (model.source !== "file") await this.deleteModel(model.id);
    }
    try {
      await fs.promises.rm(getLegacyModelsDir(), { recursive: true });
    } catch {
      // Nothing left from older Clippy versions.
    }
    this.refresh();
  }

  /** Opens a file dialog and adds the chosen GGUF (or split set). */
  public async addModelFromFile(parent?: BrowserWindow) {
    const options: Electron.OpenDialogOptions = {
      title: "Select a GGUF Model File",
      defaultPath: getStateManager().store.get("lastImportDirectory") as
        | string
        | undefined,
      filters: [{ name: "GGUF Model Files", extensions: ["gguf"] }],
      properties: ["openFile"],
    };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return undefined;

    const model = buildFileModel(result.filePaths[0]);
    getStateManager().store.set(
      "lastImportDirectory",
      path.dirname(result.filePaths[0]),
    );
    // Write the model (already marked downloaded) before selecting it, so
    // the renderer never sees a selected model that is "not downloaded".
    this.putModel(model);
    getStateManager().store.set("settings.selectedModel", model.id);
    getLogger().info(`Model added from file: ${model.localPaths?.join(", ")}`);
    return model.id;
  }

  public resolveHuggingFaceSource(source: string) {
    return resolveHuggingFaceSource(source);
  }

  /** Adds a quant from a pasted Hugging Face link and starts downloading. */
  public async addModelFromHuggingFace(selected: HuggingFaceOption) {
    const option = validateHuggingFaceOption(selected);
    const id = `hf:${option.repo}:${option.key}`;
    if (!this.models[id]) {
      this.putModel({
        id,
        name: `${option.repo}: ${option.label}`,
        source: "huggingface",
        company: option.repo.split("/")[0],
        description: `GGUF model from ${option.repo}.`,
        homepage: `https://huggingface.co/${option.repo}`,
        files: option.files,
        drafter: option.drafter,
        preset: "generic",
        speculativeEnabled: true,
        size:
          option.files.reduce((total, file) => total + file.size, 0) +
          (option.drafter?.size || 0),
        downloaded: false,
      });
    }
    void this.downloadModel(id);
    return id;
  }
}

function detectSpeculative(
  mtpLayers: number,
  drafterPath?: string,
): SpeculativeKind | undefined {
  if (drafterPath && /dspark/i.test(path.basename(drafterPath))) {
    return "dspark";
  }
  if (mtpLayers > 0 || drafterPath) return "mtp";
  return undefined;
}

/**
 * Describes a local GGUF. For split files every part must be present; a
 * drafter next to the model (or in an MTP/ folder) is attached when the
 * model has no embedded MTP head.
 */
export function buildFileModel(selectedPath: string): ManagedModel {
  let paths = [selectedPath];
  const split = path.basename(selectedPath).match(SPLIT_PATTERN);
  if (split) {
    const count = Number(split[2]);
    paths = Array.from({ length: count }, (_, index) =>
      selectedPath.replace(
        SPLIT_PATTERN,
        `-${String(index + 1).padStart(5, "0")}-of-${split[2]}.gguf`,
      ),
    );
    const missing = paths.filter((part) => !fs.existsSync(part));
    if (missing.length) {
      throw new Error(
        `This model is split into ${count} files and ${missing.length} are missing: ${missing.map((part) => path.basename(part)).join(", ")}`,
      );
    }
  }

  const info = describeGguf(paths[0]);
  if (!info.architecture) {
    throw new Error(
      "This GGUF has no model architecture. Select the first file of the model.",
    );
  }
  if (/-assistant$/.test(info.architecture)) {
    throw new Error(
      "This file is an MTP drafter, not a chat model. Import the main model; Clippy attaches drafters from the same folder automatically.",
    );
  }

  const drafterPath =
    info.mtpLayers > 0 ? undefined : findLocalDrafter(path.dirname(paths[0]));
  const preset = presetForArchitecture(info.architecture);
  const size = [...paths, drafterPath]
    .filter((part): part is string => Boolean(part))
    .reduce((total, part) => total + fs.statSync(part).size, 0);
  const name = path
    .basename(paths[0])
    .replace(SPLIT_PATTERN, "")
    .replace(/\.gguf$/i, "");

  return {
    id: `file:${paths[0]}`,
    name,
    source: "file",
    description: `${info.name || name} (${info.architecture}), imported from ${path.dirname(paths[0])}.${drafterPath ? ` Uses drafter ${path.basename(drafterPath)}.` : ""}`,
    files: [],
    localPaths: paths,
    localDrafterPath: drafterPath,
    preset,
    architecture: info.architecture,
    speculative: detectSpeculative(info.mtpLayers, drafterPath),
    speculativeEnabled: true,
    draftTokens: DEFAULT_DRAFT_TOKENS[preset],
    size,
    downloaded: true,
    resolvedPaths: paths,
    resolvedDrafterPath: drafterPath,
  };
}

function findLocalDrafter(directory: string): string | undefined {
  const candidates: string[] = [];
  for (const folder of [directory, path.join(directory, "MTP")]) {
    try {
      for (const name of fs.readdirSync(folder)) {
        if (
          /^(mtp|dspark)-.*\.gguf$/i.test(name) &&
          !/bf16|f16|f32/i.test(name)
        ) {
          candidates.push(path.join(folder, name));
        }
      }
    } catch {
      // Folder does not exist.
    }
  }
  return candidates.find((file) => /q8_0/i.test(file)) || candidates[0];
}

/**
 * Converts the model list of Clippy ≤ 0.4.3 (keyed by display name, files in
 * ~/.config/Clippy/models) to the catalog/hub-cache format. Downloaded files
 * are kept and reused; nothing is downloaded again.
 */
export function migrateLegacyModels(oldModels: Record<string, any>): {
  models: ModelState;
  renamed: Record<string, string>;
} {
  const models: ModelState = {};
  const renamed: Record<string, string> = {};
  const manager = getModelManager();

  const add = (model: ManagedModel) => {
    models[model.id] = model;
    return model.id;
  };

  // Catalog quants whose files already sit in the legacy folder.
  const legacyDir = getLegacyModelsDir();
  const legacyFiles = new Set(
    fs.existsSync(legacyDir) ? fs.readdirSync(legacyDir) : [],
  );
  const catalogByFile = new Map<string, { family: string; quant: string }>();
  for (const family of MODEL_CATALOG) {
    for (const quant of family.quants) {
      const name = path
        .basename(quant.files[0].path)
        .replace(/\.gguf_file$/, ".gguf");
      catalogByFile.set(name, { family: family.id, quant: quant.id });
    }
  }

  for (const [name, old] of Object.entries(oldModels || {})) {
    if (old?.id && old?.source) {
      add(old as ManagedModel);
      continue;
    }

    try {
      if (old?.imported && old.path && fs.existsSync(old.path)) {
        renamed[name] = add(buildFileModel(old.path));
        continue;
      }

      const legacyPath =
        old?.custom && old.storageFileName
          ? path.join(legacyDir, old.storageFileName)
          : old?.path;
      if (!legacyPath || !fs.existsSync(legacyPath)) continue;

      const match = catalogByFile.get(path.basename(legacyPath));
      if (match && !old.custom) {
        renamed[name] = catalogModelId(match.family, match.quant);
      } else {
        renamed[name] = add(buildFileModel(legacyPath));
      }
    } catch (error) {
      getLogger().warn(`Could not migrate model "${name}"`, error);
    }
  }

  // Store the plain models first; catalog entries are created through the
  // manager so they get the same shape as new ones.
  getStateManager().store.set("models", models);
  for (const file of legacyFiles) {
    const match = catalogByFile.get(file);
    if (match) manager.ensureCatalogModel(match.family, match.quant);
  }

  return { models: getStateManager().store.get("models"), renamed };
}

let _modelManager: ModelManager;
export function getModelManager() {
  if (!_modelManager) {
    _modelManager = new ModelManager();
  }

  return _modelManager;
}
