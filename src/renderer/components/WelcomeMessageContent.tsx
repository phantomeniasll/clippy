import React from "react";
import { useBubbleView } from "../contexts/BubbleViewContext";
import { useSharedState } from "../contexts/SharedStateContext";
import { isModelDownloading, isModelReady } from "../../helpers/model-helpers";
import { ModelDownloadStatus } from "./ModelDownloadStatus";

export const WelcomeMessageContent: React.FC = () => {
  const { setCurrentView } = useBubbleView();
  const { models } = useSharedState();

  const downloadingModel = Object.values(models || {}).find(isModelDownloading);
  const readyModel = Object.values(models || {}).find(isModelReady);

  return (
    <div>
      <strong>Welcome to Clippy!</strong>
      <p>
        This little app is a love letter and homage to the late, great Clippy,
        the assistant from Microsoft Office 1997. The character was designed by
        illustrator Kevan Atteberry, who created more than 15 potential
        characters for Microsoft's Office Assistants. It is <i>not</i>{" "}
        affiliated, approved, or supported by Microsoft. Consider it software
        art or satire.
      </p>
      <p>
        This version of Clippy runs Large Language Models (LLMs) locally with
        llama.cpp, so you can chat with it offline. It supports models such as
        Qwen4, Qwen3.8, Gemma 4 and Inkling 2, each in several sizes, and any
        GGUF from Hugging Face or your disk.
      </p>
      <p>
        We've started downloading a small model for you in the background. You
        can choose a bigger, more powerful model in the settings.
      </p>
      <p>
        By the way, you can open or close this chat window by clicking right on
        Clippy's head.
      </p>

      {downloadingModel && (
        <div style={{ marginTop: "15px", marginBottom: "15px" }}>
          <ModelDownloadStatus model={downloadingModel} />
        </div>
      )}

      {!downloadingModel && readyModel && (
        <div style={{ marginTop: "15px", marginBottom: "15px" }}>
          <p style={{ color: "green", fontWeight: "bold" }}>
            ✓ {readyModel.name} is downloaded! Select Load Model next to the
            chat input to start chatting with Clippy.
          </p>
        </div>
      )}

      <button onClick={() => setCurrentView("settings-model")}>
        Open Model Settings
      </button>
    </div>
  );
};
