import { app, DownloadItem, session, dialog } from "electron";
import path from "path";
import fs from "fs";
import { getLogger } from "./logger";

import {
  ManagedModel,
  ModelState,
  Model,
  BUILT_IN_MODELS,
  HuggingFaceModelFile,
} from "../models";
import { DownloadState } from "../sharedState";
import { getStateManager } from "./state";
import { MockDownloadItem } from "./MockDownloadItem";
import { getDebugManager } from "./debug";
import {
  getHuggingFaceStorageFileName,
  resolveHuggingFaceSource,
  validateHuggingFaceModelFile,
} from "./huggingface";

class ModelManager {
  private downloadItems: Record<string, DownloadItem | MockDownloadItem> = {};
  private requestedDownloads = new Map<string, string>();
  private queuedDrafters = new Map<string, { basePath: string; url: string }>();

  constructor() {
    session.defaultSession.on("will-download", (event, downloadItem) =>
      this.onSessionWillDownload(event, downloadItem),
    );
  }

  private get models() {
    return getStateManager().store.get("models");
  }

  private set models(models: ModelState) {
    getStateManager().store.set("models", models);
  }

  /**
   * Returns a managed model from a model
   *
   * @param model
   * @returns
   */
  public getManagedModelFromModel(model: Model): ManagedModel {
    return {
      ...model,
      downloaded: this.getIsModelDownloaded(model),
      path: getModelPath(model),
      draftPath: model.draftUrl ? getModelDraftPath(model) : undefined,
    };
  }

  /**
   * Downloads a model by name
   *
   * @param name
   */
  public async downloadModelByName(name: string) {
    getLogger().info("Downloading model by name", name);

    const model = this.models[name];

    if (!model) {
      throw new Error(`Model not found: ${name}`);
    }
    if (!model.url) {
      throw new Error(`Model does not have a download URL: ${name}`);
    }

    if (getDebugManager().store.get("simulateDownload")) {
      this.cancelDownload(name);
      this.downloadItems[name] = new MockDownloadItem(model, () => {
        this.pollRendererModelState();
      });
    } else {
      const basePath = getModelPath(model);
      if (model.draftUrl) {
        const draftPath = getModelDraftPath(model);
        if (this.isFileReady(basePath)) {
          this.requestDownload(draftPath, model.draftUrl);
        } else if (!this.isFileReady(draftPath)) {
          this.queuedDrafters.set(draftPath, { basePath, url: model.draftUrl });
        }
      }
      this.requestDownload(basePath, model.url);
    }

    setTimeout(() => {
      this.pollRendererModelState();
    }, 500);
  }

  /**
   * Removes models from state without deleting them from disk
   *
   * @param name {string}
   * @returns {Promise<void>}
   */
  public async removeModelByName(name: string) {
    getLogger().info("Removing model by name", name);

    const models = { ...this.models };

    if (models[name]) {
      this.cancelDownload(name);

      delete models[name];
      this.models = models;
    }

    this.pollRendererModelState();
  }

  /**
   * Deletes a model by name
   *
   * @param name
   * @returns
   */
  public async deleteModelByName(name: string): Promise<boolean> {
    getLogger().info("Deleting model by name", name);

    const model = this.models[name];

    if (!model || !model.path) {
      getLogger().warn(
        `ModelManager deleteModelByName: Model not found: ${name}`,
      );
      throw new Error(`Model not found: ${name}`);
    }

    if (model.imported) {
      getLogger().warn(
        `ModelManager deleteModelByName: Tried to delete imported model: ${name}`,
      );
      throw new Error(`Refusing to delete imported model: ${name}`);
    }

    const draftPath = model.draftUrl ? getModelDraftPath(model) : undefined;
    // A preset with a drafter owns its drafter. The plain entry owns the base.
    const filePaths =
      model.draftType === "dspark" ? [draftPath] : [model.path, draftPath];
    this.cancelDownload(name);

    for (const filePath of filePaths) {
      if (!filePath) continue;
      this.cancelDownload(filePath);
      try {
        await fs.promises.unlink(filePath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          getLogger().error(
            `ModelManager: Error deleting model: ${name}`,
            error,
          );
          this.pollRendererModelState();
          return false;
        }
      }
    }

    if (model.custom) {
      const models = { ...this.models };
      delete models[name];
      this.models = models;
    }

    this.pollRendererModelState();
    return true;
  }

  /**
   * Returns a model by name
   *
   * @param name
   * @returns
   */
  public getModelByName(name: string): ManagedModel | undefined {
    return this.models[name];
  }

  /**
   * Deletes all models
   */
  public async deleteAllModels() {
    this.cancelAllDownloads();

    try {
      await fs.promises.rm(path.join(app.getPath("userData"), "models"), {
        recursive: true,
      });
    } catch (error) {
      getLogger().error(`ModelManager: Error deleting all models`, error);
    }

    this.pollRendererModelState();
  }

  /**
   * Polls the renderer model state
   */
  public pollRendererModelState() {
    process.nextTick(() => {
      getStateManager().store.set("models", this.getRendererModelState());
      getStateManager().onDidAnyChange();
    });
  }

  /**
   * Returns the initial renderer model state
   *
   * @returns
   */
  public getInitialRendererModelState(): ModelState {
    const result: ModelState = {};

    for (const model of BUILT_IN_MODELS) {
      result[model.name] = this.getManagedModelFromModel(model);
    }

    return result;
  }

  /**
   * Returns the state of the models for the renderer
   *
   * @returns
   */
  public getRendererModelState(): ModelState {
    const result: ModelState = {};

    for (const model of Object.values(this.models)) {
      const baseDownload = this.downloadItems[model.path];
      const draftDownload =
        model.draftPath && this.downloadItems[model.draftPath];
      const downloadItem =
        this.downloadItems[model.name] ||
        (baseDownload && baseDownload.getState() !== "completed"
          ? baseDownload
          : draftDownload || baseDownload);
      const downloadState: DownloadState | undefined = downloadItem
        ? {
            totalBytes: downloadItem.getTotalBytes(),
            receivedBytes: downloadItem.getReceivedBytes(),
            percentComplete: downloadItem.getPercentComplete(),
            startTime: downloadItem.getStartTime(),
            savePath: downloadItem.getSavePath(),
            currentBytesPerSecond: downloadItem.getCurrentBytesPerSecond(),
            state: downloadItem.getState(),
          }
        : undefined;

      result[model.name] = {
        name: model.name,
        company: model.company,
        size: model.size,
        url: model.url,
        path: model.path,
        description: model.description,
        homepage: model.homepage,
        draftUrl: model.draftUrl,
        draftPath: model.draftPath,
        draftType: model.draftType,
        mtpMode: model.mtpMode,
        mtpDraftTokens: model.mtpDraftTokens,
        runtimePreset: model.runtimePreset,
        custom: model.custom,
        sourceRepo: model.sourceRepo,
        storageFileName: model.storageFileName,
        imported: model.imported,
        downloaded: this.getIsModelDownloaded(model),
        downloadState,
      };
    }

    return result;
  }

  /**
   * Returns true if the model exists on disk and is not downloading
   *
   * @param model
   * @returns
   */
  public getIsModelDownloaded(model: ManagedModel | Model): boolean {
    if (getDebugManager().store.get("simulateNoModelsDownloaded")) {
      return false;
    }
    if (getDebugManager().store.get("simulateDownload")) {
      const simulated = this.downloadItems[model.name];
      return simulated
        ? simulated.getState() === "completed"
        : "downloaded" in model && Boolean(model.downloaded);
    }

    const basePath =
      "path" in model && model.path ? model.path : getModelPath(model);
    return (
      this.isFileReady(basePath) &&
      (!model.draftUrl || this.isFileReady(getModelDraftPath(model)))
    );
  }

  /**
   * Opens a file dialog to select a GGUF file and adds it as a model
   */
  public async addModelFromFile() {
    try {
      const result = await dialog.showOpenDialog({
        title: "Select a GGUF Model File",
        defaultPath: app.getPath("downloads"),
        filters: [{ name: "GGUF Model Files", extensions: ["gguf"] }],
        properties: ["openFile"],
      });

      if (result.canceled || result.filePaths.length === 0) {
        getLogger().info("No file selected for adding model.");
        return undefined;
      }

      const filePath = result.filePaths[0];
      const fileName = path.basename(filePath);
      const qwen38Model = isQwen38Model(fileName);

      if (this.models[fileName]) {
        const overwrite = await dialog.showMessageBox({
          type: "warning",
          buttons: ["Overwrite", "Cancel"],
          defaultId: 1,
          title: "Model Already Exists",
          message: `A model with the name "${fileName}" already exists. Do you want to overwrite the entry in Clippy? This will not delete the file on disk.`,
        });

        if (overwrite.response !== 0) {
          getLogger().info("User canceled overwriting the existing model.");
          return undefined;
        }
      }

      const model: ManagedModel = {
        name: fileName,
        size: Math.round(fs.statSync(filePath).size / (1024 * 1024)),
        path: filePath,
        description: `Imported GGUF model from ${filePath}.`,
        imported: true,
        ...(qwen38Model
          ? {
              mtpMode: "embedded" as const,
              mtpDraftTokens: 2,
              runtimePreset: "qwen3.8" as const,
            }
          : {}),
      };

      const models = { ...this.models, [fileName]: model };
      getStateManager().store.set("models", models);
      getStateManager().store.set("settings.selectedModel", model.name);
      this.pollRendererModelState();

      getLogger().info(`Model added from file: ${filePath}`);
      return model.name;
    } catch (error) {
      getLogger().error("Error adding model from file", error);
      throw error;
    }
  }

  /**
   * Lists runnable GGUF files from a Hugging Face repository or file URL.
   */
  public async resolveHuggingFaceSource(source: string) {
    return resolveHuggingFaceSource(source);
  }

  /**
   * Adds a selected Hugging Face GGUF to Clippy and starts its download.
   */
  public async addModelFromHuggingFace(
    selectedFile: HuggingFaceModelFile,
  ): Promise<string> {
    const file = validateHuggingFaceModelFile(selectedFile);
    const name = `${file.repoId}: ${file.filename}`;
    const qwen38Model = isQwen38Model(file.repoId, file.filename);
    const qwen36MtpModel = /qwen3\.6.+mtp-gguf$/i.test(file.repoId);

    const model: ManagedModel = {
      name,
      company: file.repoId.split("/")[0],
      size: file.size,
      url: file.url,
      path: "",
      custom: true,
      sourceRepo: file.repoId,
      storageFileName: getHuggingFaceStorageFileName(
        file.repoId,
        file.filename,
      ),
      description: `GGUF model selected from ${file.repoId}.`,
      homepage: `https://huggingface.co/${file.repoId}`,
      ...(qwen38Model
        ? {
            mtpMode: "embedded" as const,
            mtpDraftTokens: 2,
            runtimePreset: "qwen3.8" as const,
          }
        : qwen36MtpModel
          ? { mtpMode: "embedded" as const, mtpDraftTokens: 2 }
          : {}),
    };
    model.path = getModelPath(model);

    this.models = { ...this.models, [name]: model };
    getStateManager().store.set("settings.selectedModel", name);
    this.pollRendererModelState();
    await this.downloadModelByName(name);

    return name;
  }

  private requestDownload(filePath: string, url: string) {
    if (
      this.isFileReady(filePath) ||
      this.requestedDownloads.has(filePath) ||
      this.downloadItems[filePath]?.getState() === "progressing"
    ) {
      return;
    }
    this.requestedDownloads.set(filePath, url);
    try {
      session.defaultSession.downloadURL(url);
    } catch (error) {
      this.requestedDownloads.delete(filePath);
      throw error;
    }
  }

  private onSessionWillDownload(
    event: Electron.Event,
    downloadItem: DownloadItem,
  ) {
    const urlChain = downloadItem.getURLChain();
    const requested = Array.from(this.requestedDownloads).find(([, url]) =>
      urlChain.includes(url),
    );
    if (!requested) {
      event.preventDefault();
      return;
    }

    const [filePath] = requested;
    this.requestedDownloads.delete(filePath);
    this.downloadItems[filePath] = downloadItem;
    downloadItem.setSavePath(filePath);
    downloadItem.once("done", (_event, state) => {
      // A cancelled or replaced item may still deliver its completion event.
      if (this.downloadItems[filePath] !== downloadItem) return;
      for (const [draftPath, draft] of this.queuedDrafters) {
        if (draft.basePath !== filePath) continue;
        this.queuedDrafters.delete(draftPath);
        if (state === "completed") {
          try {
            this.requestDownload(draftPath, draft.url);
          } catch (error) {
            getLogger().error(
              `Could not start drafter download: ${draftPath}`,
              error,
            );
          }
        }
      }
      this.pollRendererModelState();
    });
    this.pollRendererModelState();
  }

  private isFileReady(filePath: string): boolean {
    const item = this.downloadItems[filePath];
    return (
      !this.requestedDownloads.has(filePath) &&
      (!item || item.getState() === "completed") &&
      fs.existsSync(filePath)
    );
  }

  private cancelDownload(filePath: string) {
    this.requestedDownloads.delete(filePath);
    this.queuedDrafters.delete(filePath);
    for (const [draftPath, draft] of this.queuedDrafters) {
      if (draft.basePath === filePath) this.queuedDrafters.delete(draftPath);
    }
    const downloadItem = this.downloadItems[filePath];
    delete this.downloadItems[filePath];
    if (downloadItem?.getState() === "progressing") {
      try {
        downloadItem.cancel();
      } catch (error) {
        getLogger().error(`Could not cancel download: ${filePath}`, error);
      }
    }
  }

  private cancelAllDownloads() {
    this.queuedDrafters.clear();
    this.requestedDownloads.clear();
    for (const filePath of Object.keys(this.downloadItems)) {
      this.cancelDownload(filePath);
    }
  }
}

let _modelManager: ModelManager;
export function getModelManager() {
  if (!_modelManager) {
    _modelManager = new ModelManager();
  }

  return _modelManager;
}

/**
 * Returns true if the model is on disk
 *
 * @param model
 * @returns {boolean}
 */
export function isModelOnDisk(model: ManagedModel | Model): boolean {
  const filePath =
    "path" in model && model.path ? model.path : getModelPath(model);
  const existsOnDisk = fs.existsSync(filePath);

  return existsOnDisk;
}

/**
 * Returns the path to the model on disk
 *
 * @param model
 * @returns {string}
 */
export function getModelPath(model: Model): string {
  return path.join(app.getPath("userData"), "models", getModelFileName(model));
}

export function getModelDraftPath(model: Model): string {
  if (!model.draftUrl) {
    throw new Error(`Model ${model.name} does not have a drafter`);
  }

  return path.join(
    app.getPath("userData"),
    "models",
    path
      .basename(new URL(model.draftUrl).pathname)
      .replace(/\.gguf_file$/, ".gguf"),
  );
}

/**
 * Returns the file name of the model
 *
 * @param model
 * @returns {string}
 */
export function getModelFileName(model: Model): string {
  if (model.storageFileName) return model.storageFileName;
  if (!model.url) throw new Error(`Model ${model.name} does not have a URL`);
  return path.basename(new URL(model.url).pathname);
}

function isQwen38Model(...values: string[]): boolean {
  return values.some((value) => /qwen3[._-]?8[-_.]?27b/i.test(value));
}
