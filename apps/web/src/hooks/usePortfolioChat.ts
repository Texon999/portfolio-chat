import { useEffect, useState } from "react";
import { chatApi } from "../services/chatApi";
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
        },
      ]);
    } catch {
      setError(
        language === "en"
          ? "Could not load this answer right now. Please try again."
          : "No se pudo consultar esta respuesta en este momento. Intenta de nuevo.",
      );
    } finally {
      setIsSending(false);
    }
  }

  async function sendMessage(rawText: string) {
    const message = rawText.trim();
    if (!message || isSending) return;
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
        },
      ]);
    } catch {
      setError(
        language === "en"
          ? "Connection error. You can try again or use the suggested chips."
          : "Error de conexión. Puedes reintentar o usar los chips sugeridos.",
      );
    } finally {
      setIsSending(false);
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
    askChip,
    sendMessage,
  };
}
