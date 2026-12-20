import { useEffect, useState } from "react";
import { ApiError, chatApi } from "../services/chatApi";
import type {
  ChatMessage,
  Language,
  ProfileResponse,
  SuggestedChip,
} from "../types/api";

export function usePortfolioChat(initialLanguage: Language = "es") {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [chips, setChips] = useState<SuggestedChip[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setCooldownSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  function reportError(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 429) {
      const seconds = Math.max(1, cause.retryAfterSeconds ?? 60);
      setCooldownSeconds(seconds);
      setError(
        language === "en"
          ? `Please wait ${seconds}s before sending another question.`
          : `Espera ${seconds}s antes de enviar otra pregunta.`,
      );
      return;
    }
    setError(
      language === "en"
        ? "Connection error. Please try again."
        : "Error de conexión. Intenta de nuevo.",
    );
  }

  useEffect(() => {
    let active = true;

    Promise.allSettled([chatApi.getProfile(), chatApi.getChips()]).then(
      ([profileRes, chipsRes]) => {
        if (!active) return;
        if (profileRes.status === "fulfilled") setProfile(profileRes.value);
        if (chipsRes.status === "fulfilled") setChips(chipsRes.value);
      },
    );

    return () => {
      active = false;
    };
  }, []);

  async function askChip(chip: SuggestedChip) {
    if (isSending) return;
    setError(null);
    setIsSending(true);

    const userText = chip.label[language];
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text: userText },
    ]);

    try {
      const response = await chatApi.askChip(chip.entryId, language);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: response.answer,
          status: response.status,
          sources: response.sources,
          note: response.note,
          requestId: response.requestId,
          lowConfidence: response.lowConfidence,
        },
      ]);
    } catch (cause) {
      reportError(cause);
    } finally {
      setIsSending(false);
    }
  }

  async function sendMessage(rawText: string) {
    const message = rawText.trim();
    if (!message || isSending || cooldownSeconds > 0) return;
    setError(null);
    setIsSending(true);

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text: message },
    ]);

    try {
      const response = await chatApi.sendMessage(message, language);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: response.answer,
          status: response.status,
          sources: response.sources,
          note: response.note,
          requestId: response.requestId,
          lowConfidence: response.lowConfidence,
        },
      ]);
    } catch (cause) {
      reportError(cause);
    } finally {
      setIsSending(false);
    }
  }

  async function sendFeedback(requestId: string, helpful: boolean) {
    try {
      await chatApi.sendFeedback(requestId, helpful);
    } catch {
      setError(
        language === "en"
          ? "Feedback could not be saved."
          : "No se pudo guardar el feedback.",
      );
    }
  }

  return {
    language,
    setLanguage,
    profile,
    chips,
    messages,
    isSending,
    error,
    cooldownSeconds,
    askChip,
    sendMessage,
    sendFeedback,
  };
}
