import { ChildProcessWithoutNullStreams, spawn } from "child_process";
import { createServer } from "net";
import fs from "fs";
import { getLogger } from "./logger";
import { getModelManager } from "./models";
import { getStateManager } from "./state";
import { ManagedModel } from "../models";
import {
  LlamaServerChatChunk,
  LlamaServerChatMessage,
  LlamaServerChatRequest,
  LlamaServerChatResponse,
  LlamaServerError,
  LlamaServerStartOptions,
} from "../types/interfaces";

const SERVER_HOST = "127.0.0.1";
const START_TIMEOUT_MS = 5 * 60 * 1000;
const LOG_TAIL_LINES = 40;
/** Tokens kept free for the answer when trimming old messages. */
const RESPONSE_RESERVE_TOKENS = 4096;
/** Conservative characters-per-token estimate for trimming. */
const CHARS_PER_TOKEN = 3;

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: string; reasoning_content?: string };
    delta?: { content?: string; reasoning_content?: string };
  }>;
  error?: { message?: string };
  timings?: { predicted_per_second?: number };
  usage?: { completion_tokens?: number };
};

interface StartConfig {
  modelId: string;
  speculative: boolean;
  forceCpu: boolean;
  contextSize: number;
}

/**
 * Marks llama-server as the first process the kernel's OOM killer picks, so
 * running out of memory ends the model rather than the desktop, browser or
 * editor. Raising one's own child's score needs no privileges.
 */
function preferForOomKill(pid?: number) {
  if (!pid || process.platform !== "linux") return;
  try {
    fs.writeFileSync(`/proc/${pid}/oom_score_adj`, "1000");
  } catch (error) {
    getLogger().warn("Could not raise llama-server's OOM score", error);
  }
}

/** Prefer the Nix-provided binary; fall back to llama-server on PATH. */
export function getLlamaServerExecutable(): string {
  return process.env.CLIPPY_LLAMA_SERVER || "llama-server";
}

class LlamaServerManager {
  private child: ChildProcessWithoutNullStreams | null = null;
  private port: number | null = null;
  private active: StartConfig | null = null;
  /** Last config that started successfully, for crash recovery. */
  private lastGood: StartConfig | null = null;
  private crashed = false;
  private oomKilled = false;
  private starting: { key: string; promise: Promise<void> } | null = null;
  private requests = new Map<string, AbortController>();
  private abortedRequests = new Set<string>();
  private logTail: string[] = [];
  private lastError: LlamaServerError | null = null;

  public getLastError(): LlamaServerError | null {
    return this.lastError;
  }

  public async start(
    modelId: string,
    options: LlamaServerStartOptions = {},
  ): Promise<void> {
    const model = getModelManager().getModelById(modelId);
    const settings = getStateManager().store.get("settings");
    const config: StartConfig = {
      modelId,
      // llama.cpp b10450 corrupted Qwen3.8 output when its embedded MTP model
      // ran without MTP. Keep the known-good graph for that preset.
      speculative:
        Boolean(model?.speculative) &&
        (model?.speculativeEnabled !== false || model?.preset === "qwen3.8"),
      forceCpu: Boolean(options.forceCpu),
      contextSize: settings.contextSize || 16384,
    };
    const key = JSON.stringify(config);

    if (this.active && JSON.stringify(this.active) === key && this.child) {
      return;
    }
    if (this.starting?.key === key) return this.starting.promise;

    const promise = this.startProcess(config);
    this.starting = { key, promise };
    try {
      await promise;
    } finally {
      if (this.starting?.promise === promise) this.starting = null;
    }
  }

  private async startProcess(config: StartConfig): Promise<void> {
    await this.stop();
    this.lastError = null;
    this.logTail = [];

    const model = getModelManager().getModelById(config.modelId);
    if (!model?.downloaded || !model.resolvedPaths?.length) {
      throw this.fail({
        kind: "missing-file",
        title: "The model files are missing.",
        hint: "Download the model again in Settings → Model.",
        modelId: config.modelId,
        canRetryOnCpu: false,
      });
    }
    if (
      config.speculative &&
      needsDrafter(model) &&
      !model.resolvedDrafterPath
    ) {
      throw this.fail({
        kind: "missing-file",
        title: "The speculative decoding drafter is missing.",
        hint: "Download the model again, or turn off speculative decoding for it.",
        modelId: config.modelId,
        canRetryOnCpu: false,
      });
    }

    const port = await getAvailablePort();
    const args = buildArgs(model, config, port);
    const executable = getLlamaServerExecutable();

    getLogger().info("Starting llama-server", {
      executable,
      model: config.modelId,
      preset: model.preset,
      speculative: config.speculative ? model.speculative : "off",
      forceCpu: config.forceCpu,
      args,
    });

    const child = spawn(executable, args, {
      env: getServerEnv(model),
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.child = child;
    this.port = port;
    this.crashed = false;
    this.oomKilled = false;
    preferForOomKill(child.pid);

    const onOutput = (data: Buffer) => {
      const text = data.toString().trimEnd();
      getLogger().info(`[llama-server] ${text}`);
      this.logTail.push(...text.split("\n"));
      if (this.logTail.length > LOG_TAIL_LINES) {
        this.logTail.splice(0, this.logTail.length - LOG_TAIL_LINES);
      }
    };
    child.stdout.on("data", onOutput);
    child.stderr.on("data", onOutput);

    const spawnError = new Promise<never>((_, reject) =>
      child.once("error", reject),
    );
    child.once("exit", (code, signal) => {
      getLogger().info("llama-server exited", { code, signal });
      if (this.child !== child) return;
      // An exit we did not ask for while a model was running is a crash.
      this.crashed = Boolean(this.active);
      // SIGKILL we did not send is the kernel's OOM killer. Restarting the
      // model would only push the system back into the same memory pressure.
      this.oomKilled = this.crashed && signal === "SIGKILL";
      if (this.crashed) {
        this.lastError = classifyFailure(this.logTail, config.modelId, signal);
      }
      this.child = null;
      this.port = null;
      this.active = null;
    });

    try {
      await Promise.race([waitUntilHealthy(child, port), spawnError]);
      if (this.child !== child) {
        throw new Error("llama-server was stopped while loading");
      }
      this.active = config;
      this.lastGood = config;
    } catch (error) {
      child.kill("SIGTERM");
      if (this.child === child) {
        this.child = null;
        this.port = null;
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        throw this.fail({
          kind: "incompatible-llama",
          title: "llama-server was not found.",
          hint: "Install llama.cpp (llama-server must be on PATH) or set CLIPPY_LLAMA_SERVER.",
          modelId: config.modelId,
          canRetryOnCpu: false,
        });
      }
      const failure = classifyFailure(
        this.logTail,
        config.modelId,
        child.signalCode,
        error instanceof TimeoutError,
      );
      failure.canRetryOnCpu = failure.canRetryOnCpu && !config.forceCpu;
      throw this.fail(failure);
    }
  }

  private fail(error: Omit<LlamaServerError, "logTail">): Error {
    this.lastError = { ...error, logTail: [...this.logTail] };
    return new Error(`${error.title} ${error.hint}`);
  }

  public async stop(): Promise<void> {
    for (const controller of this.requests.values()) controller.abort();
    this.requests.clear();
    this.active = null;
    this.lastGood = null;
    this.crashed = false;

    const child = this.child;
    this.child = null;
    this.port = null;
    if (!child || child.exitCode !== null || child.signalCode) return;

    child.kill("SIGTERM");
    await Promise.race([
      new Promise<void>((resolve) => child.once("exit", () => resolve())),
      new Promise<void>((resolve) =>
        setTimeout(() => {
          if (child.exitCode === null && !child.signalCode) {
            child.kill("SIGKILL");
          }
          resolve();
        }, 5000),
      ),
    ]);
  }

  public stopNow(): void {
    for (const controller of this.requests.values()) controller.abort();
    this.requests.clear();
    this.child?.kill("SIGTERM");
    this.child = null;
    this.port = null;
    this.active = null;
    this.lastGood = null;
  }

  /** Restarts the last working configuration once after a crash. */
  private async recoverFromCrash(): Promise<boolean> {
    const config = this.lastGood;
    if (!config || !this.crashed || this.oomKilled) return false;
    getLogger().warn("llama-server crashed; restarting it once", config);
    this.crashed = false;
    const key = JSON.stringify(config);
    const promise = this.startProcess(config);
    this.starting = { key, promise };
    try {
      await promise;
      return true;
    } catch (error) {
      getLogger().error("llama-server did not recover", error);
      return false;
    } finally {
      if (this.starting?.promise === promise) this.starting = null;
    }
  }

  public async chat(
    request: LlamaServerChatRequest,
    onChunk: (chunk: LlamaServerChatChunk) => void,
  ): Promise<LlamaServerChatResponse> {
    if (!this.child && !(await this.recoverFromCrash())) {
      throw new Error(
        this.lastError
          ? `${this.lastError.title} ${this.lastError.hint}`
          : "The model is not loaded. Load it in Settings → Model.",
      );
    }

    let streamed = false;
    const trackedChunk = (chunk: LlamaServerChatChunk) => {
      streamed = true;
      onChunk(chunk);
    };

    let messages = trimToContext(
      request.messages,
      request.systemPrompt,
      this.active?.contextSize || 16384,
    );
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          return await this.chatOnce(request, messages, trackedChunk);
        } catch (error) {
          const aborted = this.abortedRequests.has(request.requestUUID);
          if (aborted || streamed || attempt > 0) throw error;

          if (error instanceof ContextOverflowError && messages.length > 1) {
            // Our estimate was too optimistic; keep the newer half.
            messages = messages.slice(Math.ceil(messages.length / 2));
            continue;
          }
          if (!this.child && (await this.recoverFromCrash())) continue;
          throw error;
        }
      }
    } finally {
      this.abortedRequests.delete(request.requestUUID);
    }
  }

  private async chatOnce(
    request: LlamaServerChatRequest,
    messages: LlamaServerChatMessage[],
    onChunk: (chunk: LlamaServerChatChunk) => void,
  ): Promise<LlamaServerChatResponse> {
    if (!this.child || !this.port || !this.active) {
      throw new Error("llama-server backend is not running");
    }

    const controller = new AbortController();
    this.requests.set(request.requestUUID, controller);

    try {
      const model = getModelManager().getModelById(this.active.modelId);
      const response = await fetch(
        `http://${SERVER_HOST}:${this.port}/v1/chat/completions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            messages: [
              { role: "system", content: request.systemPrompt },
              ...messages,
            ],
            ...getSamplingParameters(model, request),
            stream: true,
            stream_options: { include_usage: true },
          }),
        },
      );
      if (!response.ok) {
        const body = (await response
          .json()
          .catch(() => ({}))) as ChatCompletionResponse;
        const message =
          body.error?.message ||
          `llama-server returned HTTP ${response.status}`;
        if (/exceeds the available context size/i.test(message)) {
          throw new ContextOverflowError(message);
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error("llama-server returned an empty response");
      }

      let content = "";
      let reasoningContent = "";
      let tokensPerSecond: number | undefined;
      let completionTokens: number | undefined;

      await consumeServerSentEvents(response.body, (body) => {
        if (body.error?.message) throw new Error(body.error.message);
        const choice = body.choices?.[0];
        const contentChunk = choice?.delta?.content;
        const reasoningChunk = choice?.delta?.reasoning_content;

        if (typeof contentChunk === "string" && contentChunk) {
          content += contentChunk;
          onChunk({ content: contentChunk });
        }
        if (typeof reasoningChunk === "string" && reasoningChunk) {
          reasoningContent += reasoningChunk;
          onChunk({ reasoningContent: reasoningChunk });
        }

        if (typeof body.timings?.predicted_per_second === "number") {
          tokensPerSecond = body.timings.predicted_per_second;
        }
        if (typeof body.usage?.completion_tokens === "number") {
          completionTokens = body.usage.completion_tokens;
        }
      });

      const thinkingTokens = reasoningContent
        ? await this.countTokens(reasoningContent, controller.signal)
        : 0;

      return {
        content,
        reasoningContent,
        tokensPerSecond,
        completionTokens,
        thinkingTokens,
      };
    } catch (error) {
      if (!this.child && !controller.signal.aborted) {
        throw new Error(
          "llama-server stopped while answering. Clippy will restart it with your next message.",
        );
      }
      throw error;
    } finally {
      this.requests.delete(request.requestUUID);
    }
  }

  private async countTokens(content: string, signal: AbortSignal) {
    if (!this.port) return 0;

    try {
      const response = await fetch(
        `http://${SERVER_HOST}:${this.port}/tokenize`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({ content, add_special: false }),
        },
      );
      if (!response.ok) return 0;

      const body = (await response.json()) as { tokens?: unknown[] };
      return Array.isArray(body.tokens) ? body.tokens.length : 0;
    } catch {
      return 0;
    }
  }

  public abort(requestUUID: string): void {
    this.abortedRequests.add(requestUUID);
    this.requests.get(requestUUID)?.abort();
  }
}

class ContextOverflowError extends Error {}
class TimeoutError extends Error {}

function needsDrafter(model: ManagedModel): boolean {
  return Boolean(model.drafter || model.localDrafterPath);
}

function buildArgs(
  model: ManagedModel,
  config: StartConfig,
  port: number,
): string[] {
  const [mainPath] = model.resolvedPaths!;
  const args = [
    "--model",
    mainPath,
    "--host",
    SERVER_HOST,
    "--port",
    String(port),
    "--ctx-size",
    String(config.contextSize),
    // Clippy serializes chat requests, so extra slots only duplicate KV
    // memory and can push --fit to move layers back to the CPU.
    "--parallel",
    "1",
    "--jinja",
    "--no-webui",
  ];
  if (model.resolvedNgramPath) args.push("--ple", model.resolvedNgramPath);

  if (config.forceCpu) {
    args.push(
      "--fit",
      "off",
      "--device",
      "none",
      "--gpu-layers",
      "0",
      "--spec-draft-device",
      "none",
    );
  } else {
    args.push(...getDeviceArgs(model));
  }

  if (["qwen4", "qwen3.8", "qwen3.6"].includes(model.preset)) {
    args.push(
      "--flash-attn",
      "on",
      "--cache-type-k",
      "q8_0",
      "--cache-type-v",
      "q8_0",
      "--reasoning-format",
      "deepseek",
    );
  }

  if (config.speculative && model.speculative) {
    const drafterPath = model.resolvedDrafterPath;
    const draftTokens = String(
      model.preset === "qwen3.8"
        ? process.env.CLIPPY_QWEN38_MTP_DRAFT_TOKENS || model.draftTokens || 2
        : model.draftTokens || 2,
    );
    args.push(
      "--spec-type",
      model.speculative === "dspark" ? "draft-dspark" : "draft-mtp",
      "--spec-draft-n-max",
      draftTokens,
    );
    if (drafterPath) {
      args.push("--spec-draft-model", drafterPath);
      if (!config.forceCpu) args.push("--spec-draft-ngl", "all");
    }
  }

  return args;
}

/** GPU placement for the OmniBook's Radeon 860M, which shares system RAM. */
function getDeviceArgs(model: ManagedModel): string[] {
  switch (model.preset) {
    case "qwen4":
      // Unsloth's recommended Qwen4 setup: keep the 11-22 GB n-gram table on
      // the CPU and read its rows from disk on demand (--lazy-mode on)
      // instead of holding it in RAM. --fit refuses to run once -ot is set,
      // so place every other layer on the GPU explicitly; on the 860M the
      // 13-20 GB of weights fit in its share of system memory.
      return [
        "--fit",
        "off",
        "--gpu-layers",
        process.env.CLIPPY_QWEN4_GPU_LAYERS || "all",
        "--load-mode",
        "mmap",
        "--lazy-mode",
        "on",
        "--override-tensor",
        "per_layer_token_embd=CPU",
      ];
    case "qwen3.8": {
      if (shouldUseCpuForQwen38()) {
        return [
          "--fit",
          "off",
          "--device",
          "none",
          "--spec-draft-device",
          "none",
        ];
      }
      const fullGpuMaxBytes =
        Number(process.env.CLIPPY_QWEN38_FULL_GPU_MAX_MIB || "10000") *
        1024 *
        1024;
      if (model.size <= fullGpuMaxBytes) {
        // Small quants fit completely in the shared pool; benchmarks were
        // faster and stable with every layer explicitly on ROCm.
        return [
          "--fit",
          "off",
          "--gpu-layers",
          "all",
          "--spec-draft-ngl",
          "all",
        ];
      }
      return [
        "--fit",
        "on",
        "--fit-target",
        process.env.CLIPPY_QWEN38_FIT_TARGET || "4096",
      ];
    }
    case "inkling2":
      // Keep the largest tensors file-backed on the CPU instead of pinning
      // the whole GGUF in GTT.
      return [
        "--fit",
        "off",
        "--load-mode",
        "mmap",
        "--cpu-moe",
        "--gpu-layers",
        "all",
        "--no-warmup",
      ];
    default:
      return [
        "--fit",
        "on",
        "--fit-target",
        process.env.CLIPPY_FIT_TARGET || "4096",
      ];
  }
}

function getSamplingParameters(
  model: ManagedModel | undefined,
  request: LlamaServerChatRequest,
): Record<string, unknown> {
  const effort = request.reasoningEffort || "xhigh";
  const thinking = effort !== "off";

  switch (model?.preset) {
    case "qwen4":
    case "qwen3.8":
    case "qwen3.6":
      // Official Qwen thinking / non-thinking presets.
      return {
        temperature: thinking ? 1.0 : 0.7,
        top_k: 20,
        top_p: thinking ? 0.95 : 0.8,
        min_p: 0.0,
        presence_penalty: thinking ? 0.0 : 1.5,
        repeat_penalty: 1.0,
        reasoning_format: "deepseek",
        chat_template_kwargs: {
          enable_thinking: thinking,
          preserve_thinking: true,
          ...(thinking
            ? {
                // Qwen4 accepts xhigh/high/low/off; it has no "medium".
                reasoning_effort:
                  model.preset === "qwen4" && effort === "medium"
                    ? "high"
                    : effort,
              }
            : {}),
        },
      };
    case "inkling2":
      return { temperature: 1.0, top_k: 0, top_p: 1.0, min_p: 0.0 };
    default:
      return { temperature: request.temperature, top_k: request.topK };
  }
}

/**
 * Drops the oldest messages until the conversation fits the context window
 * with room for the answer. The newest message is always kept.
 */
function trimToContext(
  messages: LlamaServerChatMessage[],
  systemPrompt: string,
  contextSize: number,
): LlamaServerChatMessage[] {
  const budget =
    Math.max(1024, contextSize - RESPONSE_RESERVE_TOKENS) * CHARS_PER_TOKEN -
    systemPrompt.length;
  const kept: LlamaServerChatMessage[] = [];
  let used = 0;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    const length =
      message.content.length + (message.reasoning_content?.length || 0);
    if (kept.length > 0 && used + length > budget) break;
    kept.unshift(message);
    used += length;
  }
  if (kept.length < messages.length) {
    getLogger().info(
      `Trimmed ${messages.length - kept.length} old messages to fit the ${contextSize}-token context`,
    );
  }
  return kept;
}

function classifyFailure(
  logTail: string[],
  modelId: string,
  signal?: NodeJS.Signals | null,
  timedOut = false,
): LlamaServerError {
  const log = logTail.join("\n");
  const base = { logTail: [...logTail], modelId };

  if (timedOut) {
    return {
      ...base,
      kind: "timeout",
      title: "Loading the model took longer than 5 minutes.",
      hint: "The disk or memory may be too slow for this model. Try a smaller quant.",
      canRetryOnCpu: false,
    };
  }
  if (
    /out of memory|failed to allocate|ErrorOutOfDeviceMemory|hipErrorOutOfMemory|cudaMalloc failed|unable to allocate|bad_alloc/i.test(
      log,
    ) ||
    signal === "SIGKILL"
  ) {
    return {
      ...base,
      kind: "out-of-memory",
      title:
        "There was not enough memory, so the model was stopped to keep your other apps running.",
      hint: "Close large apps or pick a smaller quant, then load it again. Lowering the context size in Settings → Parameters also helps.",
      canRetryOnCpu: true,
    };
  }
  if (/unknown model architecture|unsupported model architecture/i.test(log)) {
    const arch = log.match(/architecture:? '([^']+)'/i)?.[1];
    return {
      ...base,
      kind: "unsupported-model",
      title: `This llama.cpp build does not support the model${arch ? ` architecture "${arch}"` : ""}.`,
      hint: "Update llama.cpp, or choose a different model.",
      canRetryOnCpu: false,
    };
  }
  if (
    /ErrorDeviceLost|device lost|HSA_STATUS_ERROR|hipError|GPU hang|amdgpu.*reset|ring .* timeout/i.test(
      log,
    ) ||
    signal === "SIGSEGV" ||
    signal === "SIGABRT"
  ) {
    return {
      ...base,
      kind: "gpu-crash",
      title: "The GPU driver crashed while running the model.",
      hint: "Retry on the CPU, or try a smaller quant.",
      canRetryOnCpu: true,
    };
  }
  if (
    /failed to open|No such file or directory|split .*(missing|not found)/i.test(
      log,
    )
  ) {
    return {
      ...base,
      kind: "missing-file",
      title: "A model file is missing or unreadable.",
      hint: "Delete the model and download it again.",
      canRetryOnCpu: false,
    };
  }
  if (/invalid argument|unknown argument|error: unrecognized/i.test(log)) {
    return {
      ...base,
      kind: "incompatible-llama",
      title: "The installed llama.cpp is too old or too new for Clippy.",
      hint: "Use the llama.cpp build that ships with Clippy's Nix package.",
      canRetryOnCpu: false,
    };
  }
  return {
    ...base,
    kind: "unknown",
    title: "llama-server stopped while loading the model.",
    hint: "See the log below for details.",
    canRetryOnCpu: true,
  };
}

/**
 * Extra environment for llama-server.
 *
 * With unified memory on ROCm (CLIPPY_LLAMA_BACKEND=rocm sets it for the
 * Radeon 860M), llama.cpp's HIP graphs replay stale per-token data from the
 * managed compute buffer. Qwen4 then repeats the previous token after the
 * first one, and MTP aborts on garbage token ids. Graphs gave no decode
 * speedup in that mode, so Qwen4 runs without them. The Nix llama.cpp also
 * carries a patch that does this for every model; this covers other builds.
 */
function getServerEnv(model: ManagedModel): NodeJS.ProcessEnv {
  const env = { ...process.env };
  if (
    model.preset === "qwen4" &&
    process.env.CLIPPY_LLAMA_BACKEND?.toLowerCase() === "rocm"
  ) {
    env.GGML_CUDA_DISABLE_GRAPHS = "1";
  }
  return env;
}

function shouldUseCpuForQwen38(): boolean {
  const override = process.env.CLIPPY_QWEN38_DEVICE?.toLowerCase();
  if (override === "cpu" || override === "none") return true;
  if (override === "auto" || override === "gpu") return false;

  // The packaged HIP backend has a gfx1151-compatible kernel build plus UMA
  // enabled for the gfx1152 Radeon 860M. The older Vulkan backend remains
  // unsafe by default on this APU because RADV can stall the desktop while
  // evicting a model-sized GTT allocation.
  if (process.env.CLIPPY_LLAMA_BACKEND?.toLowerCase() === "rocm") return false;

  if (process.platform !== "linux") return false;

  try {
    return fs.readdirSync("/sys/class/drm").some((entry) => {
      if (!/^card\d+$/.test(entry)) return false;
      const deviceId = fs
        .readFileSync(`/sys/class/drm/${entry}/device/device`, "utf8")
        .trim()
        .toLowerCase();
      // AMD Radeon 860M (gfx1152).
      return deviceId === "0x1114";
    });
  } catch {
    return false;
  }
}

async function consumeServerSentEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatCompletionResponse) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const consumeBuffer = (flush = false) => {
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = flush ? "" : blocks.pop() || "";

    for (const block of blocks) {
      const data = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (!data || data === "[DONE]") continue;

      let event: ChatCompletionResponse;
      try {
        event = JSON.parse(data) as ChatCompletionResponse;
      } catch (error) {
        getLogger().warn("Could not parse llama-server stream event", {
          error,
        });
        continue;
      }
      onEvent(event);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    consumeBuffer();
  }

  buffer += decoder.decode();
  if (buffer.trim()) buffer += "\n\n";
  consumeBuffer(true);
}

async function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, SERVER_HOST, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not allocate a llama-server port"));
        return;
      }
      server.close((error) => (error ? reject(error) : resolve(address.port)));
    });
  });
}

async function waitUntilHealthy(
  child: ChildProcessWithoutNullStreams,
  port: number,
): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode) {
      throw new Error(
        `llama-server exited while loading (${child.signalCode || `code ${child.exitCode}`})`,
      );
    }

    try {
      const response = await fetch(`http://${SERVER_HOST}:${port}/health`, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) return;
    } catch {
      // The socket is not ready yet.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new TimeoutError("Timed out while loading the llama-server model");
}

let manager: LlamaServerManager | null = null;
export function getLlamaServerManager(): LlamaServerManager {
  if (!manager) manager = new LlamaServerManager();
  return manager;
}
