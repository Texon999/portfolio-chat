import type { ReactNode } from "react";

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;
const LINK_STYLES = {
  dark: "#E36B6B",
  light: "#9E2626",
} as const;

function parseHttpUrl(value: string): URL | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed;
    }
  } catch {
    // No es una URL válida: se muestra como texto plano.
  }
  return null;
}

interface LinkifiedTextProps {
  text: string;
  isDark: boolean;
}

export function LinkifiedText({ text, isDark }: LinkifiedTextProps) {
  const pattern = new RegExp(URL_PATTERN.source, URL_PATTERN.flags);
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const start = match.index;
    const rawMatch = match[0];
    const trailingMatch = TRAILING_PUNCTUATION.exec(rawMatch);
    const trailing = trailingMatch?.[0] ?? "";
    const candidate =
      trailing.length > 0 ? rawMatch.slice(0, -trailing.length) : rawMatch;

    if (!parseHttpUrl(candidate)) continue;

    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }
    nodes.push(
      <a
        key={`link-${start}`}
        href={candidate}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 decoration-1 hover:opacity-80 break-words"
        style={{ color: isDark ? LINK_STYLES.dark : LINK_STYLES.light }}
      >
        {candidate}
      </a>,
    );
    if (trailing) nodes.push(trailing);
    lastIndex = start + rawMatch.length;
  }

  if (nodes.length === 0) return <>{text}</>;

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <>{nodes}</>;
}
