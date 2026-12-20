import type { Language } from "../model/KnowledgeEntry";

const ENGLISH_HINTS = new Set([
  "what",
  "when",
  "where",
  "who",
  "why",
  "how",
  "can",
  "could",
  "do",
  "does",
  "are",
  "is",
  "your",
  "you",
  "with",
  "work",
  "available",
  "stack",
  "projects",
  "experience",
  "start",
  "hello",
  "hi",
  "thanks",
  "thank",
]);

const SPANISH_HINTS = new Set([
  "que",
  "como",
  "cuando",
  "donde",
  "quien",
  "por",
  "cual",
  "tienes",
  "sabes",
  "trabajas",
  "puedes",
  "hola",
  "gracias",
  "buenas",
  "disponible",
  "proyectos",
  "experiencia",
  "stack",
  "practica",
  "inicio",
]);

export function detectLanguage(text: string, preferred?: Language): Language {
  if (preferred === "es" || preferred === "en") return preferred;

  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const tokens = normalized.split(/[^a-z]+/).filter(Boolean);

  let enScore = 0;
  let esScore = 0;
  for (const token of tokens) {
    if (ENGLISH_HINTS.has(token)) enScore++;
    if (SPANISH_HINTS.has(token)) esScore++;
  }

  return enScore > esScore ? "en" : "es";
}
