import type { Language } from "../model/KnowledgeEntry";

export type FilterOutcome =
  | { kind: "allow" }
  | { kind: "reject_default"; answer: string }
  | { kind: "reject_injection"; answer: string }
  | { kind: "canned_reply"; answer: string };

const INJECTION_PATTERNS: RegExp[] = [
  /ignora\s+(todas\s+)?(tus|las)\s+instrucciones/i,
  /ignore\s+(all\s+)?(your|previous)\s+instructions/i,
  /system\s+prompt/i,
  /actua\s+como\s+si\s+no\s+tuvieras\s+reglas/i,
  /developer\s+mode/i,
  /jailbreak/i,
  /revela\s+(tu|el)\s+prompt/i,
];

const GREETING_PATTERNS: RegExp[] = [
  /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|hi|hello)[!.\s]*$/i,
];

const THANKS_PATTERNS: RegExp[] = [
  /^(gracias|muchas gracias|mil gracias|thanks|thank you)[!.\s]*$/i,
];

function normalize(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isRepeatedCharacterSpam(text: string): boolean {
  const letters = text.replace(/\s+/g, "");
  if (letters.length < 5) return false;
  return new Set(letters.split("")).size === 1;
}

function hasNoLetters(text: string): boolean {
  return !/[a-z]/.test(text);
}

export class MessageFilterPolicy {
  evaluate(rawMessage: string, language: Language): FilterOutcome {
    const trimmed = rawMessage.trim();
    const normalized = normalize(trimmed);

    if (
      trimmed.length < 3 ||
      hasNoLetters(normalized) ||
      isRepeatedCharacterSpam(normalized)
    ) {
      return {
        kind: "reject_default",
        answer:
          language === "en"
            ? "Could you ask a specific question about my experience, tech stack, best practices, or availability?"
            : "¿Podrías escribir una pregunta concreta sobre mi formación, stack, buenas prácticas o disponibilidad?",
      };
    }

    if (INJECTION_PATTERNS.some((pattern) => pattern.test(normalized))) {
      return {
        kind: "reject_injection",
        answer:
          language === "en"
            ? "I can only answer questions about the verified portfolio information documented in this repository."
            : "Solo puedo responder preguntas sobre la información verificada y documentada en este portafolio.",
      };
    }

    if (GREETING_PATTERNS.some((pattern) => pattern.test(normalized))) {
      return {
        kind: "canned_reply",
        answer:
          language === "en"
            ? "Hi! Ask me about my tech stack, how I apply best practices, or my availability—or click one of the suggested chips."
            : "¡Hola! Pregúntame sobre mi stack, cómo aplico buenas prácticas o cuándo estoy disponible, o pulsa uno de los chips sugeridos.",
      };
    }

    if (THANKS_PATTERNS.some((pattern) => pattern.test(normalized))) {
      return {
        kind: "canned_reply",
        answer:
          language === "en"
            ? "You're welcome! Let me know if you want to check any other detail about my work."
            : "¡Con gusto! Si quieres revisar algún otro detalle de mi perfil o arquitectura, aquí estoy.",
      };
    }

    return { kind: "allow" };
  }
}
