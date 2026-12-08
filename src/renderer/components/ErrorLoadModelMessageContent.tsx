import { useState } from "react";

import { clippyApi } from "../clippyApi";
import { useSharedState } from "../contexts/SharedStateContext";
import { useChat } from "../contexts/ChatContext";
import { LlamaServerError } from "../../types/interfaces";

interface ErrorLoadModelMessageContentProps {
  error: unknown;
  details?: LlamaServerError | null;
}

export const ErrorLoadModelMessageContent: React.FC<
  ErrorLoadModelMessageContentProps
> = ({ error, details }) => {
  const { settings } = useSharedState();
  const { loadModel, isModelLoading } = useChat();
  const [showLog, setShowLog] = useState(false);
  const errorText = formatError(error);

  const handleCopyDebugInfo = async () => {
    clippyApi.clipboardWrite({
      text: JSON.stringify(
        {
          error: errorText,
          details,
          settings,
          state: await clippyApi.getDebugInfo(),
        },
        null,
        2,
      ),
    });
  };

  return (
    <div>
      <p>
        <strong>{details?.title || "Clippy could not load the model."}</strong>
      </p>
      <p>{details?.hint || errorText}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {details?.canRetryOnCpu && (
          <button
            disabled={isModelLoading}
            onClick={() => void loadModel({ forceCpu: true })}
          >
            Retry on CPU
          </button>
        )}
        <button disabled={isModelLoading} onClick={() => void loadModel()}>
          Try again
        </button>
        {details?.logTail?.length ? (
          <button onClick={() => setShowLog(!showLog)}>
            {showLog ? "Hide log" : "Show log"}
          </button>
        ) : null}
        <button onClick={handleCopyDebugInfo}>Copy debug info</button>
      </div>
      {showLog && details?.logTail && (
        <pre style={{ maxHeight: 200, overflow: "auto", fontSize: "0.8em" }}>
          {details.logTail.slice(-20).join("\n")}
        </pre>
      )}
    </div>
  );
};

function formatError(error: unknown): string {
  const text =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : safeStringify(error);
  return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
