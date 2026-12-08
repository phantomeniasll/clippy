import {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { Message } from "../components/Message";
import { clippyApi } from "../clippyApi";
import { SharedStateContext } from "./SharedStateContext";
import {
  areAnyModelsReadyOrDownloading,
  isModelDownloading,
} from "../../helpers/model-helpers";
import { WelcomeMessageContent } from "../components/WelcomeMessageContent";
import {
  ChatRecord,
  LlamaServerStartOptions,
  MessageRecord,
} from "../../types/interfaces";
import { ErrorLoadModelMessageContent } from "../components/ErrorLoadModelMessageContent";
import { MODEL_CATALOG } from "../../catalog";

type ClippyNamedStatus =
  | "welcome"
  | "idle"
  | "responding"
  | "thinking"
  | "goodbye";

export type ChatContextType = {
  messages: Message[];
  addMessage: (message: Message) => Promise<void>;
  setMessages: (messages: Message[]) => void;
  animationKey: string;
  setAnimationKey: (animationKey: string) => void;
  status: ClippyNamedStatus;
  setStatus: (status: ClippyNamedStatus) => void;
  isModelLoaded: boolean;
  isModelLoading: boolean;
  loadedModelName?: string;
  loadModel: (options?: LlamaServerStartOptions) => Promise<void>;
  unloadModel: () => Promise<void>;
  isChatWindowOpen: boolean;
  setIsChatWindowOpen: (isChatWindowOpen: boolean) => void;
  answerReady: boolean;
  setAnswerReady: (answerReady: boolean) => void;
  chatRecords: Record<string, ChatRecord>;
  currentChatRecord: ChatRecord;
  selectChat: (chatId: string) => void;
  startNewChat: () => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
  deleteAllChats: () => Promise<void>;
};

export const ChatContext = createContext<ChatContextType | undefined>(
  undefined,
);

export function ChatProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentChatRecord, setCurrentChatRecord] = useState<ChatRecord>({
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    preview: "",
  });
  const [chatRecords, setChatRecords] = useState<Record<string, ChatRecord>>(
    {},
  );
  const [animationKey, setAnimationKey] = useState<string>("");
  const [status, setStatus] = useState<ClippyNamedStatus>("welcome");
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [loadedModelName, setLoadedModelName] = useState<string>();
  const { settings, models } = useContext(SharedStateContext);
  const [isChatWindowOpen, setIsChatWindowOpen] = useState(false);
  const [answerReady, setAnswerReady] = useState(false);
  const [hasPerformedStartupCheck, setHasPerformedStartupCheck] =
    useState(false);
  const isLoadingModelRef = useRef(false);

  useEffect(() => {
    if (isChatWindowOpen) setAnswerReady(false);
  }, [isChatWindowOpen, answerReady]);

  useEffect(() => {
    void clippyApi.shouldOpenChatOnStart().then((shouldOpen) => {
      if (shouldOpen) setIsChatWindowOpen(true);
    });

    clippyApi.offToggleChatRequested();
    clippyApi.onToggleChatRequested(() => {
      setIsChatWindowOpen((isOpen) => !isOpen);
    });

    return () => clippyApi.offToggleChatRequested();
  }, []);

  const addMessage = useCallback(
    async (message: Message) => {
      setMessages((prevMessages) => [...prevMessages, message]);
    },
    [currentChatRecord, messages],
  );

  const startNewChat = useCallback(async () => {
    // No need if there are no messages, we'll just keep the current chat
    // and update the timestamps
    if (messages.length === 0) {
      setCurrentChatRecord({
        ...currentChatRecord,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      return;
    }

    const newChatRecord = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      preview: "",
    };

    setCurrentChatRecord(newChatRecord);
    setChatRecords((prevChatRecords) => ({
      ...prevChatRecords,
      [newChatRecord.id]: newChatRecord,
    }));
    setMessages([]);
  }, [currentChatRecord, messages]);

  const loadModel = useCallback(
    async (options: LlamaServerStartOptions = {}) => {
      if (isLoadingModelRef.current) return;
      isLoadingModelRef.current = true;
      setIsModelLoading(true);
      setIsModelLoaded(false);
      setLoadedModelName(undefined);

      const selectedModel = settings.selectedModel
        ? models[settings.selectedModel]
        : undefined;
      if (!selectedModel?.downloaded) {
        isLoadingModelRef.current = false;
        setIsModelLoading(false);
        throw new Error("Select a downloaded model before loading it");
      }

      try {
        await clippyApi.startLlamaServer(selectedModel.id, options);
        setIsModelLoaded(true);
        setLoadedModelName(selectedModel.id);
      } catch (error) {
        console.error(error);
        const details = await clippyApi
          .getLlamaServerLastError()
          .catch((): null => null);

        addMessage({
          id: crypto.randomUUID(),
          children: (
            <ErrorLoadModelMessageContent error={error} details={details} />
          ),
          sender: "clippy",
          createdAt: Date.now(),
        });
      } finally {
        isLoadingModelRef.current = false;
        setIsModelLoading(false);
      }
    },
    [settings.selectedModel, models, addMessage],
  );

  const unloadModel = useCallback(async () => {
    setIsModelLoading(true);
    setIsModelLoaded(false);
    setLoadedModelName(undefined);

    try {
      await clippyApi.stopLlamaServer();
    } finally {
      setIsModelLoading(false);
    }
  }, []);

  const selectChat = useCallback(async (chatId: string) => {
    try {
      const chatWithMessages = await clippyApi.getChatWithMessages(chatId);

      if (chatWithMessages) {
        setMessages(chatWithMessages.messages);
        setCurrentChatRecord(chatWithMessages.chat);
      }

      // The whole conversation is sent with every request, so switching
      // chats needs no model reload.
    } catch (error) {
      console.error(error);
    }
  }, []);

  const deleteChat = useCallback(
    async (chatId: string) => {
      await clippyApi.deleteChat(chatId);

      setChatRecords((prevChatRecords) => {
        const newChatRecords = { ...prevChatRecords };
        delete newChatRecords[chatId];
        return newChatRecords;
      });

      if (currentChatRecord.id === chatId) {
        await startNewChat();
      }
    },
    [currentChatRecord.id],
  );

  const deleteAllChats = useCallback(async () => {
    await clippyApi.deleteAllChats();

    setChatRecords({});
    setMessages([]);
    startNewChat();
  }, []);

  // Update the chat record in the database whenever messages change
  useEffect(() => {
    const updatedChatRecord = {
      ...currentChatRecord,
      updatedAt: Date.now(),
      preview: currentChatRecord.preview || getPreviewFromMessages(messages),
    };

    const chatWithMessages = {
      chat: updatedChatRecord,
      messages: messages.map(messageRecordFromMessage),
    };

    setCurrentChatRecord(updatedChatRecord);

    clippyApi.writeChatWithMessages(chatWithMessages).catch((error) => {
      console.error(error);
    });
  }, [messages]);

  // Loading is deliberately user-controlled so starting Clippy does not fill
  // RAM/VRAM. Selecting another model unloads the current one, but never loads
  // the replacement automatically.
  useEffect(() => {
    if (loadedModelName && loadedModelName !== settings.selectedModel) {
      void unloadModel().catch((error) => {
        console.error(error);
      });
    }
  }, [loadedModelName, settings.selectedModel, unloadModel]);

  // If the selected model is gone (deleted, or its files were removed),
  // fall back to the first downloaded model. A model that is downloading
  // again keeps its selection.
  useEffect(() => {
    const selected = settings.selectedModel
      ? models[settings.selectedModel]
      : undefined;
    if (!selected || (!selected.downloaded && !isModelDownloading(selected))) {
      const downloadedModel = Object.values(models).find(
        (model) => model.downloaded,
      );

      if (downloadedModel) {
        clippyApi.setState("settings.selectedModel", downloadedModel.name);
      }
    }
  }, [models, settings.selectedModel]);

  // At app startup, initially load the chat records from the main process
  useEffect(() => {
    clippyApi.getChatRecords().then((chatRecords) => {
      setChatRecords(chatRecords);
    });
  }, []);

  // At app startup, check if any models are ready. If none are, kick off a download
  // for our smallest model and tell the user about it.
  useEffect(() => {
    if (
      messages.length > 0 ||
      Object.keys(models).length === 0 ||
      areAnyModelsReadyOrDownloading(models)
    ) {
      return;
    }

    if (hasPerformedStartupCheck) {
      return;
    }

    setHasPerformedStartupCheck(true);

    addMessage({
      id: crypto.randomUUID(),
      children: <WelcomeMessageContent />,
      content: "Welcome to Clippy!",
      sender: "clippy",
      createdAt: Date.now(),
    });

    const downloadModelIfNoneReady = async () => {
      // Start with the smallest catalog model.
      const family = MODEL_CATALOG.find((item) => item.id === "gemma-4-e2b");
      if (!family) return;
      const id = await clippyApi.ensureCatalogModel(
        family.id,
        family.defaultQuant,
      );
      await clippyApi.downloadModel(id);
    };

    void downloadModelIfNoneReady();
  }, [models]);

  // Subscribe to the main process's newChat event
  useEffect(() => {
    clippyApi.offNewChat();
    clippyApi.onNewChat(async () => {
      await startNewChat();
    });

    return () => {
      clippyApi.offNewChat();
    };
  }, [startNewChat]);

  const value = {
    chatRecords,
    currentChatRecord,
    selectChat,
    deleteChat,
    deleteAllChats,
    startNewChat,
    messages,
    addMessage,
    setMessages,
    animationKey,
    setAnimationKey,
    status,
    setStatus,
    isModelLoaded,
    isModelLoading,
    loadedModelName,
    loadModel,
    unloadModel,
    isChatWindowOpen,
    setIsChatWindowOpen,
    answerReady,
    setAnswerReady,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);

  if (!context) {
    throw new Error("useChat must be used within a ChatProvider");
  }

  return context;
}

function messageRecordFromMessage(message: Message): MessageRecord {
  return {
    id: message.id,
    content: message.content,
    reasoningContent: message.reasoningContent,
    tokensPerSecond: message.tokensPerSecond,
    completionTokens: message.completionTokens,
    thinkingTokens: message.thinkingTokens,
    sender: message.sender,
    createdAt: message.createdAt,
  };
}

function getPreviewFromMessages(messages: Message[]): string {
  if (messages.length === 0) {
    return "";
  }

  if (messages[0].sender === "clippy") {
    return "Welcome to Clippy!";
  }

  // Remove newlines and limit to 100 characters
  return messages[0].content.replace(/\n/g, " ").substring(0, 100);
}
