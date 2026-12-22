import { useEffect, useState } from "react";
import { ZambranoLabel } from "./ZambranoLabel";

interface LoadingIndicatorProps {
  isDark: boolean;
}

export function LoadingIndicator({ isDark }: LoadingIndicatorProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  const seconds = (elapsedMs / 1000).toFixed(1);
  const statusText =
    elapsedMs < 600
      ? "Consultando respuesta..."
      : elapsedMs < 1300
        ? "Procesando perfil..."
        : "Casi listo...";

  return (
    <div
      className="relative flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 animate-msg-in rounded-xl px-2 py-2 -mx-2"
      role="status"
      aria-label="Consultando respuesta"
      style={{
        backgroundImage: isDark
          ? "radial-gradient(ellipse 240px 56px at 56px 18px, rgba(196, 48, 48, 0.055), transparent 72%)"
          : "radial-gradient(ellipse 240px 56px at 56px 18px, rgba(158, 38, 38, 0.03), transparent 72%)",
      }}
    >
      <ZambranoLabel isDark={isDark} mode="loading" />

      <div className="flex items-center gap-3 min-w-0">
        <div className="inline-flex items-end gap-1 h-4" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className="w-1.5 h-1.5 rounded-[1px] pixel-hop"
              style={{
                backgroundColor: isDark ? "#C93B3B" : "#9E2626",
                animationDelay: `${idx * 130}ms`,
              }}
            />
          ))}
        </div>

        <span
          className="text-xs truncate"
          style={{ color: isDark ? "#A69E9F" : "#655D5F" }}
        >
          {statusText}
        </span>

        <span
          className="font-mono text-[10px] tabular-nums shrink-0"
          style={{ color: isDark ? "#787173" : "#857C7E" }}
        >
          {seconds}s
        </span>
      </div>
    </div>
  );
}
