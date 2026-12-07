import Store from "electron-store";

import { getChatWindow, getMainWindow, setFont, setFontSize } from "./windows";
import { IpcMessages } from "../ipc-messages";
import os from "os";
import { getModelManager, migrateLegacyModels } from "./models";
import { EMPTY_SHARED_STATE, SettingsState, SharedState } from "../sharedState";
import { getLogger } from "./logger";
import { setupAppMenu } from "./menu";

export class StateManager {
  public store = new Store<SharedState>({
    // modelsVersion has no default on purpose: a missing value marks a
    // config from Clippy <= 0.4.3 that still needs migrating.
    defaults: EMPTY_SHARED_STATE,
  });

  /**
   * Runs once after the singleton exists, because the model manager reads
   * and writes this store.
   */
  public initialize() {
    this.store.set("system", { totalMemory: os.totalmem() });
    this.ensureCorrectModelState();
    this.ensureCorrectSettingsState();

    this.store.onDidAnyChange(this.onDidAnyChange);

    // Handle settings changes
    this.store.onDidChange("settings", (newValue, oldValue) => {
      this.onSettingsChange(newValue, oldValue);
    });
  }

  public updateModelState() {
    getModelManager().refresh();
  }

  private ensureCorrectSettingsState() {
    const settings = this.store.get("settings");

    // Default model exists?
    if (settings.selectedModel) {
      const model = this.store.get("models")[settings.selectedModel];

      if (!model?.downloaded) {
        settings.selectedModel = undefined;
      }
    }

    if (settings.contextSize === undefined) {
      settings.contextSize = 16384;
    }

    if (settings.topK === undefined) {
      settings.topK = 10;
    }

    if (settings.temperature === undefined) {
      settings.temperature = 0.7;
    }

    if (settings.useMtp === undefined) {
      settings.useMtp = true;
    }

    if (settings.reasoningEffort === undefined) {
      settings.reasoningEffort = "xhigh";
    }

    this.store.set("settings", settings);
  }

  private ensureCorrectModelState() {
    if ((this.store.get("modelsVersion") ?? 1) < 2) {
      const settings = this.store.get("settings");
      const { renamed } = migrateLegacyModels(
        (this.store.get("models") || {}) as Record<string, unknown>,
      );
      if (settings.selectedModel && renamed[settings.selectedModel]) {
        this.store.set(
          "settings.selectedModel",
          renamed[settings.selectedModel],
        );
      }
      if (settings.useMtp === false) {
        for (const id of Object.values(renamed)) {
          try {
            getModelManager().setSpeculativeEnabled(id, false);
          } catch {
            // The model was not migrated.
          }
        }
      }
      this.store.set("modelsVersion", 2);
      getLogger().info("Migrated model list", renamed);
    }

    // Recompute download state from disk; stale progress from a previous
    // run is dropped.
    getModelManager().refresh();
  }

  /**
   * Handles settings changes.
   *
   * @param newValue
   * @param oldValue
   */
  private onSettingsChange(newValue: SettingsState, oldValue?: SettingsState) {
    if (!oldValue) {
      return;
    }

    if (oldValue.clippyAlwaysOnTop !== newValue.clippyAlwaysOnTop) {
      getMainWindow()?.setAlwaysOnTop(newValue.clippyAlwaysOnTop);
    }

    if (oldValue.chatAlwaysOnTop !== newValue.chatAlwaysOnTop) {
      getChatWindow()?.setAlwaysOnTop(newValue.chatAlwaysOnTop);
    }

    if (oldValue.defaultFontSize !== newValue.defaultFontSize) {
      setFontSize(newValue.defaultFontSize);
    }

    if (oldValue.defaultFont !== newValue.defaultFont) {
      setFont(newValue.defaultFont);
    }

    // Update the menu, which contains state
    setupAppMenu();

    // Log the settings change by getting a deep diff
    const diff = Object.keys(newValue).reduce(
      (acc, key) => {
        const typedKey = key as keyof SettingsState;
        if (newValue[typedKey] !== oldValue[typedKey]) {
          acc[typedKey] = newValue[typedKey];
        }

        return acc;
      },
      {} as Record<string, unknown>,
    );
    getLogger().info("Settings changed", diff);
  }

  /**
   * Notifies the renderer that the state has changed.
   *
   * @param newValue
   */
  public onDidAnyChange(newValue: SharedState = this.store.store) {
    getMainWindow()?.webContents.send(IpcMessages.STATE_CHANGED, newValue);
  }
}

let _stateManager: StateManager | null = null;

export function getStateManager() {
  if (!_stateManager) {
    _stateManager = new StateManager();
    _stateManager.initialize();
  }

  return _stateManager;
}
