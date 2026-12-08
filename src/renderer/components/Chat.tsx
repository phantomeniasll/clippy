import { useRef, useState } from "react";

import { Message } from "./Message";
import { ChatInput } from "./ChatInput";
import { ANIMATION_KEYS_BRACKETS } from "../clippy-animation-helpers";
import { useChat } from "../contexts/ChatContext";
import { clippyApi } from "../clippyApi";
import { useSharedState } from "../contexts/SharedStateContext";

export type ChatProps = {
  style?: React.CSSProperties;
};

export function Chat({ style }: ChatProps) {
  const {
    setAnimationKey,
    setStatus,
    status,
    messages,
    addMessage,
    setAnswerReady,
    isChatWindowOpen,
  } = useChat();
  const [streamingMessageContent, setStreamingMessageContent] =
    useState<string>("");
  const [streamingReasoningContent, setStreamingReasoningContent] =
    useState<string>("");
  const [lastRequestUUID, setLastRequestUUID] = useState<string>(
    crypto.randomUUID(),
  );
  const { settings } = useSharedState();
  const abortedRef = useRef(false);

  const handleAbortMessage = () => {
    abortedRef.current = true;
    void clippyApi.abortLlamaServerRequest(lastRequestUUID);
  };

  const handleSendMessage = async (message: string) => {
    if (status !== "idle") {
      return;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      content: message,
      sender: "user",
      createdAt: Date.now(),
    };

    await addMessage(userMessage);
    setAnswerReady(false);
    setStreamingMessageContent("");
    setStreamingReasoningContent("");
    setStatus("thinking");

    // What streamed so far, kept if the user aborts the answer.
    const partial = { content: "", reasoning: "" };

    try {
      const requestUUID = crypto.randomUUID();
      setLastRequestUUID(requestUUID);
      abortedRef.current = false;

      let fullContent = "";
      let filteredContent = "";
      let hasSetAnimationKey = false;
      let receivedStreamedContent = false;

      const consumeChunk = (chunk: string) => {
        if (fullContent === "") {
          setStatus("responding");
        }

        if (!hasSetAnimationKey) {
          const { text, animationKey } = filterMessageContent(
            fullContent + chunk,
          );

          filteredContent = text;
          fullContent = fullContent + chunk;

          if (animationKey) {
            setAnimationKey(animationKey);
            hasSetAnimationKey = true;
          }
        } else {
          filteredContent += chunk;
        }

        partial.content = filteredContent;
        setStreamingMessageContent(filteredContent);
      };

      {
        const response = await clippyApi.llamaServerChat(
          {
            requestUUID,
            systemPrompt: (settings.systemPrompt || "").replace(
              "[LIST OF ANIMATIONS]",
              ANIMATION_KEYS_BRACKETS.join(", "),
            ),
            topK: settings.topK,
            temperature: settings.temperature,
            reasoningEffort: settings.reasoningEffort,
            messages: [
              ...messages
                .filter((item) => item.content)
                .map((item) => ({
                  role:
                    item.sender === "clippy"
                      ? ("assistant" as const)
                      : ("user" as const),
                  content: item.content || "",
                  reasoning_content:
                    item.sender === "clippy"
                      ? item.reasoningContent || undefined
                      : undefined,
                })),
              { role: "user", content: message },
            ],
          },
          (chunk) => {
            if (chunk.reasoningContent) {
              partial.reasoning += chunk.reasoningContent;
              setStreamingReasoningContent(
                (current) => current + chunk.reasoningContent,
              );
            }
            if (chunk.content) {
              receivedStreamedContent = true;
              consumeChunk(chunk.content);
            }
          },
        );

        if (!receivedStreamedContent && response.content) {
          consumeChunk(response.content);
        }

        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          content: filteredContent,
          reasoningContent: response.reasoningContent,
          tokensPerSecond: response.tokensPerSecond,
          completionTokens: response.completionTokens,
          thinkingTokens: response.thinkingTokens,
          sender: "clippy",
          createdAt: Date.now(),
        };
        await addMessage(assistantMessage);
        if (!isChatWindowOpen) setAnswerReady(true);
      }
    } catch (error) {
      console.error(error);
      if (abortedRef.current || isAbortError(error)) {
        if (partial.content || partial.reasoning) {
          await addMessage({
            id: crypto.randomUUID(),
            content: partial.content
              ? `${partial.content} … (stopped)`
              : "(stopped)",
            reasoningContent: partial.reasoning || undefined,
            sender: "clippy",
            createdAt: Date.now(),
          });
        }
      } else {
        await addMessage({
          id: crypto.randomUUID(),
          content: `Sorry, something went wrong: ${getErrorMessage(error)}`,
          sender: "clippy",
          createdAt: Date.now(),
        });
      }
    } finally {
      setStreamingMessageContent("");
      setStreamingReasoningContent("");
      setStatus("idle");
    }
  };

  return (
    <div style={style} className="chat-container">
      {messages.map((message) => (
        <Message key={message.id} message={message} />
      ))}
      {(status === "responding" || streamingReasoningContent) && (
        <Message
          message={{
            id: "streaming",
            content: streamingMessageContent,
            reasoningContent: streamingReasoningContent,
            sender: "clippy",
            createdAt: Date.now(),
          }}
        />
      )}
      <ChatInput onSend={handleSendMessage} onAbort={handleAbortMessage} />
    </div>
  );
}

/**
 * Filter the message content to get the text and animation key
 *
 * @param content - The content of the message
 * @returns The text and animation key
 */
function filterMessageContent(content: string): {
  text: string;
  animationKey: string;
} {
  let text = content;
  let animationKey = "";

  if (content === "[") {
    text = "";
  } else if (/^\[[A-Za-z]*$/m.test(content)) {
    text = content.replace(/^\[[A-Za-z]*$/m, "").trim();
  } else {
    // Check for animation keys in brackets
    for (const key of ANIMATION_KEYS_BRACKETS) {
      if (content.startsWith(key)) {
        animationKey = key.slice(1, -1);
        text = content.slice(key.length).trim();
        break;
      }
    }
  }

  return { text, animationKey };
}

function getErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // Electron prefixes errors thrown in the main process.
  return message.replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    "",
  );
}

function isAbortError(error: unknown): boolean {
  return /abort/i.test(error instanceof Error ? error.message : String(error));
}
