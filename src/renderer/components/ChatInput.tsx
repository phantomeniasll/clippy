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

  const handleSend = useCallback(() => {
    const trimmedMessage = message.trim();

    if (trimmedMessage) {
      onSend(trimmedMessage);
      setMessage("");
    }
  }, [message, onSend]);

  const handleAbort = useCallback(() => {
    setMessage("");
    onAbort();
  }, [onAbort]);

  const handleSendOrAbort = useCallback(() => {
    if (status === "responding") {
      handleAbort();
    } else {
      handleSend();
    }
  }, [status, handleSend, handleAbort]);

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
      const trimmedMessage = message.trim();

      if (trimmedMessage) {
        onSend(trimmedMessage);
        setMessage("");
      }

      e.preventDefault();
      e.stopPropagation();
    }
  };

  const placeholder = isModelLoaded
    ? "Type a message, press Enter to send..."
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
          disabled={!isModelLoaded}
          style={buttonStyle}
          onClick={handleSendOrAbort}
        >
          {status === "responding" ? "Abort" : "Send"}
        </button>
      )}
    </div>
  );
}
