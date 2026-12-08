import { useState, useEffect, useRef, useCallback } from "react";
import { useChat } from "../contexts/ChatContext";
import { useSharedState } from "../contexts/SharedStateContext";
import { isModelDownloading } from "../../helpers/model-helpers";

export type ChatInputProps = {
  onSend: (message: string) => void;
  onAbort: () => void;
};

export function ChatInput({ onSend, onAbort }: ChatInputProps) {
  const { status } = useChat();
  const [message, setMessage] = useState("");
  const { isModelLoaded, isModelLoading, loadModel } = useChat();
  const { settings, models } = useSharedState();
  const selectedModel = settings.selectedModel
    ? models[settings.selectedModel]
    : undefined;
  // Models are never loaded automatically, so offer loading right here.
  const canLoad =
    !isModelLoaded && !isModelLoading && Boolean(selectedModel?.downloaded);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Clippy is busy from the moment a message is sent: first while the model
  // thinks, then while it writes the answer. Both phases can be aborted.
  const isBusy = status === "thinking" || status === "responding";

  const handleSend = useCallback(() => {
    const trimmedMessage = message.trim();

    // Keep what the user typed while an answer is still being generated.
    if (trimmedMessage && !isBusy) {
      onSend(trimmedMessage);
      setMessage("");
    }
  }, [message, onSend, isBusy]);

  const handleSendOrAbort = useCallback(() => {
    if (isBusy) {
      onAbort();
    } else {
      handleSend();
    }
  }, [isBusy, handleSend, onAbort]);

  const buttonStyle: React.CSSProperties = {
    alignSelf: "flex-end",
    height: "23px",
  };

  useEffect(() => {
    if (isModelLoaded && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isModelLoaded]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      handleSend();
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === "Escape" && isBusy) {
      onAbort();
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const placeholder = isModelLoaded
    ? isBusy
      ? "Clippy is answering... press Esc or Abort to stop."
      : "Type a message, press Enter to send..."
    : isModelLoading
      ? `Loading ${selectedModel?.name || "the model"}...`
      : selectedModel?.downloaded
        ? `Select Load Model to start chatting with ${selectedModel.name}.`
        : isModelDownloading(selectedModel) ||
            Object.values(models).some(isModelDownloading)
          ? "Downloading a model... Load it once the download finishes."
          : "No model yet. Download one in Settings → Model.";

  return (
    <div style={{ display: "flex", alignItems: "flex-end" }}>
      <textarea
        rows={1}
        ref={textareaRef}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        disabled={!isModelLoaded}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        style={{
          flex: 1,
          marginRight: "8px",
          resize: "vertical",
          minHeight: "23px",
          width: 80,
        }}
      />
      {canLoad ? (
        <button style={buttonStyle} onClick={() => void loadModel()}>
          Load Model
        </button>
      ) : (
        <button
          disabled={!isModelLoaded && !isBusy}
          style={buttonStyle}
          onClick={handleSendOrAbort}
          title={isBusy ? "Stop the answer (Esc)" : "Send (Enter)"}
        >
          {isBusy ? "Abort" : "Send"}
        </button>
      )}
    </div>
  );
}
