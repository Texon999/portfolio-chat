import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chatApi } from "../services/chatApi";
import {
  MAX_CHARS,
  type ChatMessage,
  type PortfolioProfileDto,
  type RetryPayload,
  type SimulationMode,
  type SuggestedChipDto,
  type UiMessageStatus,
} from "../types/api";

function makeLocalId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

interface UsePortfolioChatOptions {
  onStatusChange?: (status: UiMessageStatus) => void;
  onPositiveFeedback?: () => void;
}

export function usePortfolioChat(options: UsePortfolioChatOptions = {}) {
  const [profile, setProfile] = useState<PortfolioProfileDto | null>(null);
  const [chips, setChips] = useState<SuggestedChipDto[]>([]);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [simulationMode, setSimulationMode] = useState<SimulationMode>("auto");

  const onStatusChangeRef = useRef(options.onStatusChange);
  const onPositiveFeedbackRef = useRef(options.onPositiveFeedback);
  onStatusChangeRef.current = options.onStatusChange;
  onPositiveFeedbackRef.current = options.onPositiveFeedback;

  // Carga inicial de perfil y preguntas sugeridas desde la API
  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setProfileLoading(true);
      setProfileError(null);

      try {
        const data = await chatApi.fetchProfile();
        if (cancelled) return;
        setProfile(data);
        setChips(Array.isArray(data.suggestedChips) ? data.suggestedChips : []);
      } catch (error) {
        if (cancelled) return;
        setProfileError(
          error instanceof Error
            ? error.message
            : "No fue posible cargar las preguntas sugeridas.",
        );
        setChips([]);
      } finally {
        if (!cancelled) {
          setProfileLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  const persistUnanswered = useCallback(
    (msgId: string, question: string, requestId: string | null) => {
      chatApi
        .reportUnansweredQuestion(question, requestId)
        .then(() => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId ? { ...m, unansweredStatus: "saved" } : m,
            ),
          );
        })
        .catch(() => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId ? { ...m, unansweredStatus: "error" } : m,
            ),
          );
        });
    },
    [],
  );

  const sendMessage = useCallback(
    async (customText?: string) => {
      const text = (typeof customText === "string" ? customText : input).trim();
      if (!text || isLoading || text.length > MAX_CHARS) return;

      const userMsg: ChatMessage = {
        id: makeLocalId("u"),
        role: "user",
        content: text,
      };

      setMessages((prev) => [...prev, userMsg]);
      if (typeof customText !== "string") setInput("");
      setIsLoading(true);

      try {
        const res = await chatApi.sendMessage(text, simulationMode);
        const msgId = makeLocalId("a");
        const isUnanswered = res.status === "no_answer";

        setMessages((prev) => [
          ...prev,
          {
            id: msgId,
            role: "assistant",
            requestId: res.requestId,
            status: res.status,
            usedEntryIds: res.usedEntryIds ?? [],
            content: res.answer,
            note: res.note ?? null,
            lowConfidence: Boolean(res.lowConfidence),
            unansweredStatus: isUnanswered ? "saving" : null,
            feedback: null,
            feedbackPending: false,
            retryPayload: { type: "message", value: text },
          },
        ]);

        onStatusChangeRef.current?.(res.status);

        if (isUnanswered) {
          persistUnanswered(msgId, text, res.requestId);
        }
      } catch (error) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeLocalId("err"),
            role: "assistant",
            requestId: null,
            status: "network_error",
            content: "No se pudo obtener respuesta en este momento.",
            note:
              error instanceof Error
                ? error.message
                : "Verifica la conexión con el servidor e inténtalo de nuevo.",
            retryPayload: { type: "message", value: text },
          },
        ]);
        onStatusChangeRef.current?.("network_error");
      } finally {
        setIsLoading(false);
      }
    },
    [input, isLoading, persistUnanswered, simulationMode],
  );

  const selectChip = useCallback(
    async (chip: SuggestedChipDto) => {
      if (isLoading) return;

      const userMsg: ChatMessage = {
        id: makeLocalId("u"),
        role: "user",
        content: chip.label,
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      try {
        const res = await chatApi.sendChip(chip.entryId, simulationMode);
        const msgId = makeLocalId("a");
        const isUnanswered = res.status === "no_answer";

        setMessages((prev) => [
          ...prev,
          {
            id: msgId,
            role: "assistant",
            requestId: res.requestId,
            status: res.status,
            usedEntryIds: res.usedEntryIds ?? [],
            content: res.answer,
            note: res.note ?? null,
            lowConfidence: Boolean(res.lowConfidence),
            unansweredStatus: isUnanswered ? "saving" : null,
            feedback: null,
            feedbackPending: false,
            retryPayload: { type: "chip", value: chip },
          },
        ]);

        onStatusChangeRef.current?.(res.status);

        if (isUnanswered) {
          persistUnanswered(msgId, chip.label, res.requestId);
        }
      } catch (error) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeLocalId("err"),
            role: "assistant",
            requestId: null,
            status: "network_error",
            content: "No se pudo consultar esta pregunta sugerida.",
            note:
              error instanceof Error
                ? error.message
                : "Intenta nuevamente en unos segundos.",
            retryPayload: { type: "chip", value: chip },
          },
        ]);
        onStatusChangeRef.current?.("network_error");
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, persistUnanswered, simulationMode],
  );

  const retry = useCallback(
    (payload: RetryPayload) => {
      if (isLoading) return;
      if (payload.type === "chip") {
        void selectChip(payload.value);
      } else {
        void sendMessage(payload.value);
      }
    },
    [isLoading, selectChip, sendMessage],
  );

  const sendFeedback = useCallback(
    async (msgId: string, requestId: string, helpful: boolean) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, feedbackPending: true } : m)),
      );

      try {
        await chatApi.sendFeedback(requestId, helpful);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  feedback: helpful ? "up" : "down",
                  feedbackPending: false,
                }
              : m,
          ),
        );
        if (helpful) {
          onPositiveFeedbackRef.current?.();
        }
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId ? { ...m, feedbackPending: false } : m,
          ),
        );
      }
    },
    [],
  );

  const resetChat = useCallback(() => {
    setMessages([]);
    setInput("");
  }, []);

  const latestAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "assistant") return messages[i].id;
    }
    return null;
  }, [messages]);

  return {
    profile,
    chips,
    profileLoading,
    profileError,
    messages,
    input,
    setInput,
    isLoading,
    hasMessages: messages.length > 0,
    latestAssistantId,
    simulationMode,
    setSimulationMode,
    sendMessage,
    selectChip,
    retry,
    sendFeedback,
    resetChat,
  };
}
