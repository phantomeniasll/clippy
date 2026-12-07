import { SharedState } from "../sharedState";
import {
  ChatRecord,
  ChatWithMessages,
  ClippyDebugInfo,
  Versions,
  LlamaServerChatChunk,
  LlamaServerChatRequest,
  LlamaServerChatResponse,
  LlamaServerError,
  LlamaServerStartOptions,
} from "../types/interfaces";
import { DebugState } from "../debugState";

import type { BubbleView } from "./contexts/BubbleViewContext";
import { Data } from "electron";
import { HuggingFaceOption } from "../models";

export type ClippyApi = {
  // Window
  toggleChatWindow: () => Promise<void>;
  showChatWindow: () => Promise<void>;
  onToggleChatRequested: (callback: () => void) => void;
  offToggleChatRequested: () => void;
  minimizeChatWindow: () => Promise<void>;
  maximizeChatWindow: () => Promise<void>;
  onSetBubbleView: (callback: (bubbleView: BubbleView) => void) => void;
  offSetBubbleView: () => void;
  popupAppMenu: () => void;
  // Models
  updateModelState: () => Promise<void>;
  downloadModel: (id: string) => Promise<void>;
  cancelModelDownload: (id: string) => Promise<void>;
  ensureCatalogModel: (
    familyId: string,
    quantId: string,
    ngramTableId?: string,
  ) => Promise<string>;
  setModelSpeculative: (id: string, enabled: boolean) => Promise<void>;
  removeModel: (id: string) => Promise<void>;
  deleteModel: (id: string) => Promise<boolean>;
  deleteAllModels: () => Promise<boolean>;
  addModelFromFile: () => Promise<string | undefined>;
  resolveHuggingFaceSource: (source: string) => Promise<HuggingFaceOption[]>;
  addModelFromHuggingFace: (option: HuggingFaceOption) => Promise<string>;
  startLlamaServer: (
    modelId: string,
    options?: LlamaServerStartOptions,
  ) => Promise<void>;
  getLlamaServerLastError: () => Promise<LlamaServerError | null>;
  stopLlamaServer: () => Promise<void>;
  llamaServerChat: (
    request: LlamaServerChatRequest,
    onChunk: (chunk: LlamaServerChatChunk) => void,
  ) => Promise<LlamaServerChatResponse>;
  abortLlamaServerRequest: (requestUUID: string) => Promise<void>;
  // State
  offStateChanged: () => void;
  onStateChanged: (callback: (state: SharedState) => void) => void;
  getFullState: () => Promise<SharedState>;
  getState: (key: string) => Promise<any>;
  setState: (key: string, value: any) => Promise<void>;
  openStateInEditor: () => Promise<void>;
  // Debug
  offDebugStateChanged: () => void;
  onDebugStateChanged: (callback: (state: DebugState) => void) => void;
  getFullDebugState: () => Promise<DebugState>;
  getDebugState: (key: string) => Promise<any>;
  setDebugState: (key: string, value: any) => Promise<void>;
  openDebugStateInEditor: () => Promise<void>;
  getDebugInfo(): Promise<ClippyDebugInfo>;
  // App
  getVersions: () => Promise<Versions>;
  checkForUpdates: () => Promise<void>;
  shouldOpenChatOnStart: () => Promise<boolean>;
  // Chats
  getChatRecords: () => Promise<Record<string, ChatRecord>>;
  getChatWithMessages: (chatId: string) => Promise<ChatWithMessages | null>;
  writeChatWithMessages: (chatWithMessages: ChatWithMessages) => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
  deleteAllChats: () => Promise<void>;
  onNewChat: (callback: () => void) => void;
  offNewChat: () => void;
  // Clipboard
  clipboardWrite: (data: Data) => Promise<void>;
};

declare global {
  interface Window {
    clippy: ClippyApi;
  }
}

export const clippyApi = window["clippy"];
