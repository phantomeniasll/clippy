import { BrowserWindow, clipboard, Data, ipcMain } from "electron";
import {
  toggleChatWindow,
  showChatWindow,
  maximizeChatWindow,
  minimizeChatWindow,
  getChatWindow,
  getMainWindow,
} from "./windows";
import { IpcMessages } from "../ipc-messages";
import { getModelManager } from "./models";
import { getStateManager } from "./state";
import { getChatManager } from "./chats";
import { ChatWithMessages } from "../types/interfaces";
import { getMainAppMenu } from "./menu";
import { checkForUpdates } from "./update";
import { getVersions } from "./helpers/getVersions";
import { getClippyDebugInfo } from "./debug-clippy";
import { getDebugManager } from "./debug";
import { getLlamaServerManager } from "./llama-server";
import {
  LlamaServerChatRequest,
  LlamaServerStartOptions,
} from "../types/interfaces";
import { HuggingFaceOption } from "../models";

export function setupIpcListeners() {
  // Window
  ipcMain.handle(IpcMessages.TOGGLE_CHAT_WINDOW, () => toggleChatWindow());
  ipcMain.handle(IpcMessages.SHOW_CHAT_WINDOW, () => showChatWindow());
  ipcMain.handle(IpcMessages.MINIMIZE_CHAT_WINDOW, () => minimizeChatWindow());
  ipcMain.handle(IpcMessages.MAXIMIZE_CHAT_WINDOW, () => maximizeChatWindow());
  ipcMain.handle(IpcMessages.POPUP_APP_MENU, () => getMainAppMenu().popup());

  // App
  ipcMain.handle(IpcMessages.APP_CHECK_FOR_UPDATES, () => checkForUpdates());
  ipcMain.handle(IpcMessages.APP_GET_VERSIONS, () => getVersions());

  // Model
  ipcMain.handle(IpcMessages.DOWNLOAD_MODEL, (_, id: string) => {
    // Downloads run in the background and report progress through state.
    void getModelManager().downloadModel(id);
  });
  ipcMain.handle(IpcMessages.CANCEL_MODEL_DOWNLOAD, (_, id: string) =>
    getModelManager().cancelDownload(id),
  );
  ipcMain.handle(
    IpcMessages.ENSURE_CATALOG_MODEL,
    (_, familyId: string, quantId: string, ngramTableId?: string) =>
      getModelManager().ensureCatalogModel(familyId, quantId, ngramTableId),
  );
  ipcMain.handle(
    IpcMessages.SET_MODEL_SPECULATIVE,
    (_, id: string, enabled: boolean) =>
      getModelManager().setSpeculativeEnabled(id, enabled),
  );
  ipcMain.handle(IpcMessages.REMOVE_MODEL, (_, id: string) =>
    getModelManager().removeModel(id),
  );
  ipcMain.handle(IpcMessages.DELETE_MODEL, (_, id: string) =>
    getModelManager().deleteModel(id),
  );
  ipcMain.handle(IpcMessages.DELETE_ALL_MODELS, () =>
    getModelManager().deleteAllModels(),
  );
  ipcMain.handle(IpcMessages.ADD_MODEL_FROM_FILE, (event) => {
    // Parent the dialog to the visible Clippy window so it opens in front
    // of the always-on-top windows instead of behind them.
    const chatWindow = getChatWindow();
    const parent =
      (chatWindow?.isVisible() ? chatWindow : undefined) ||
      BrowserWindow.fromWebContents(event.sender) ||
      getMainWindow();
    return getModelManager().addModelFromFile(parent || undefined);
  });
  ipcMain.handle(IpcMessages.RESOLVE_HUGGING_FACE_SOURCE, (_, source: string) =>
    getModelManager().resolveHuggingFaceSource(source),
  );
  ipcMain.handle(
    IpcMessages.ADD_MODEL_FROM_HUGGING_FACE,
    (_, option: HuggingFaceOption) =>
      getModelManager().addModelFromHuggingFace(option),
  );
  ipcMain.handle(
    IpcMessages.LLAMA_SERVER_START,
    (_, modelId: string, options?: LlamaServerStartOptions) =>
      getLlamaServerManager().start(modelId, options),
  );
  ipcMain.handle(IpcMessages.LLAMA_SERVER_STOP, () =>
    getLlamaServerManager().stop(),
  );
  ipcMain.handle(IpcMessages.LLAMA_SERVER_LAST_ERROR, () =>
    getLlamaServerManager().getLastError(),
  );
  ipcMain.handle(
    IpcMessages.LLAMA_SERVER_CHAT,
    (event, request: LlamaServerChatRequest) =>
      getLlamaServerManager().chat(request, (chunk) => {
        event.sender.send(
          IpcMessages.LLAMA_SERVER_CHAT_CHUNK,
          request.requestUUID,
          chunk,
        );
      }),
  );
  ipcMain.handle(IpcMessages.LLAMA_SERVER_ABORT, (_, requestUUID: string) =>
    getLlamaServerManager().abort(requestUUID),
  );

  // State
  ipcMain.handle(IpcMessages.STATE_UPDATE_MODEL_STATE, () =>
    getStateManager().updateModelState(),
  );
  ipcMain.handle(
    IpcMessages.STATE_GET_FULL,
    () => getStateManager().store.store,
  );
  ipcMain.handle(IpcMessages.STATE_SET, (_, key: string, value: any) =>
    getStateManager().store.set(key, value),
  );
  ipcMain.handle(IpcMessages.STATE_GET, (_, key: string) =>
    getStateManager().store.get(key),
  );
  ipcMain.handle(IpcMessages.STATE_OPEN_IN_EDITOR, () =>
    getStateManager().store.openInEditor(),
  );

  // Debug
  ipcMain.handle(
    IpcMessages.DEBUG_STATE_GET_FULL,
    () => getDebugManager().store.store,
  );
  ipcMain.handle(IpcMessages.DEBUG_STATE_SET, (_, key: string, value: any) =>
    getDebugManager().store.set(key, value),
  );
  ipcMain.handle(IpcMessages.DEBUG_STATE_GET, (_, key: string) =>
    getDebugManager().store.get(key),
  );
  ipcMain.handle(IpcMessages.DEBUG_STATE_OPEN_IN_EDITOR, () =>
    getDebugManager().store.openInEditor(),
  );
  ipcMain.handle(IpcMessages.DEBUG_GET_DEBUG_INFO, () => getClippyDebugInfo());

  // Chat
  ipcMain.handle(IpcMessages.CHAT_GET_CHAT_RECORDS, () =>
    getChatManager().getChats(),
  );
  ipcMain.handle(IpcMessages.CHAT_GET_CHAT_WITH_MESSAGES, (_, chatId: string) =>
    getChatManager().getChatWithMessages(chatId),
  );
  ipcMain.handle(
    IpcMessages.CHAT_WRITE_CHAT_WITH_MESSAGES,
    (_, chatWithMessages: ChatWithMessages) =>
      getChatManager().writeChatWithMessages(chatWithMessages),
  );
  ipcMain.handle(IpcMessages.CHAT_DELETE_CHAT, (_, chatId: string) =>
    getChatManager().deleteChat(chatId),
  );
  ipcMain.handle(IpcMessages.CHAT_DELETE_ALL_CHATS, () =>
    getChatManager().deleteAllChats(),
  );

  // Clipboard
  ipcMain.handle(IpcMessages.CLIPBOARD_WRITE, (_, data: Data) =>
    clipboard.write(data, "clipboard"),
  );
}
