import type { CSSProperties } from "react";

interface ZambranoLabelProps {
  isDark: boolean;
  mode?: "idle" | "loading" | "fresh";
}

export function ZambranoLabel({ isDark, mode = "idle" }: ZambranoLabelProps) {
  const isLoading = mode === "loading";
  const isFresh = mode === "fresh";

  const baseColor = isDark ? "#C93B3B" : "#9E2626";
  const textShadow = isDark
    ? isFresh
      ? "0 0 10px rgba(201, 59, 59, 0.28)"
      : "0 0 6px rgba(201, 59, 59, 0.14)"
    : isFresh
      ? "0 0 8px rgba(158, 38, 38, 0.16)"
      : "none";

  const labelStyle = {
    color: isLoading ? undefined : baseColor,
    textShadow: isLoading ? "none" : textShadow,
    "--sweep-base": isDark ? "#A82A2A" : "#8A1F1F",
    "--sweep-mid": isDark ? "#C93B3B" : "#A62828",
    "--sweep-peak": isDark ? "#E05246" : "#C93B3B",
  } as CSSProperties;

  return (
    <div className="relative shrink-0 sm:w-[88px] inline-flex items-center gap-1.5 pt-0.5 select-none">
      {(isLoading || isFresh) && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-x-2 -inset-y-1 rounded-full blur-md ${
            isLoading ? "zambrano-glow-breathe" : ""
          }`}
          style={{
            background: isDark
              ? "radial-gradient(ellipse at center, rgba(196, 48, 48, 0.2), transparent 72%)"
              : "radial-gradient(ellipse at center, rgba(158, 38, 38, 0.12), transparent 72%)",
          }}
        />
      )}

      <span
        aria-hidden="true"
        className={`relative w-1.5 h-1.5 rounded-full shrink-0 ${
          isLoading ? "zambrano-orb-pulse" : ""
        }`}
        style={{
          backgroundColor: baseColor,
          boxShadow: isDark
            ? isLoading || isFresh
              ? "0 0 6px rgba(201, 59, 59, 0.5)"
              : "0 0 3px rgba(201, 59, 59, 0.28)"
            : "none",
        }}
      />

      <span
        className={`relative font-mono text-[13px] font-semibold tracking-tight ${
          isLoading ? "zambrano-shimmer" : isFresh ? "zambrano-flare" : ""
        }`}
        style={labelStyle}
      >
        zambrano:
      </span>
    </div>
  );
}
