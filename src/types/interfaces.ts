export interface MessageRecord {
  id: string;
  content?: string;
  reasoningContent?: string;
  tokensPerSecond?: number;
  completionTokens?: number;
  thinkingTokens?: number;
  sender: "user" | "clippy";
  createdAt: number;
}

export interface ChatRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  preview: string;
}

export interface ChatWithMessages {
  chat: ChatRecord;
  messages: MessageRecord[];
}

export interface LlamaServerChatMessage {
  role: "user" | "assistant";
  content: string;
  reasoning_content?: string;
}

export interface LlamaServerChatRequest {
  requestUUID: string;
  messages: LlamaServerChatMessage[];
  systemPrompt: string;
  topK?: number;
  temperature?: number;
  reasoningEffort?: import("../sharedState").ReasoningEffort;
}

export interface LlamaServerStartOptions {
  /** Run on the CPU only, e.g. after a GPU crash or out-of-memory error. */
  forceCpu?: boolean;
}

export type LlamaServerErrorKind =
  | "out-of-memory"
  | "unsupported-model"
  | "gpu-crash"
  | "missing-file"
  | "incompatible-llama"
  | "timeout"
  | "unknown";

/** Details of the last failed start or crash, for the error bubble. */
export interface LlamaServerError {
  kind: LlamaServerErrorKind;
  title: string;
  hint: string;
  logTail: string[];
  modelId?: string;
  canRetryOnCpu: boolean;
}

export interface LlamaServerChatChunk {
  content?: string;
  reasoningContent?: string;
}

export interface LlamaServerChatResponse {
  content: string;
  reasoningContent: string;
  tokensPerSecond?: number;
  completionTokens?: number;
  thinkingTokens: number;
}

export type ChatRecordsState = Record<string, ChatRecord>;

export interface Versions extends NodeJS.ProcessVersions {
  clippy: string;
  electron: string;
  llamaCpp: string;
  chromium: string;
}

export type NestedRecord<T> = {
  [key: string]: T | NestedRecord<T>;
};

export interface ClippyDebugInfo {
  platform: string;
  arch: string;
  versions: Record<string, string>;
  llamaServer: string;
  hubCache: string;
  lastLlamaServerError: LlamaServerError | null;
  gpu: unknown;
}
