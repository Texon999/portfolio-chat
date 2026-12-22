import { useEffect, useRef, type CSSProperties } from "react";

interface CanvasBackgroundProps {
  isDark: boolean;
  reducedMotion: boolean;
}

const BG_MOTES = [
  { left: "8%", top: "82%", size: 3, dur: "16s", delay: "-2s" },
  { left: "17%", top: "65%", size: 2, dur: "20s", delay: "-9s" },
  { left: "29%", top: "88%", size: 3, dur: "18s", delay: "-5s" },
  { left: "43%", top: "76%", size: 2, dur: "22s", delay: "-11s" },
  { left: "56%", top: "90%", size: 3, dur: "17s", delay: "-3s" },
  { left: "68%", top: "72%", size: 2, dur: "19s", delay: "-14s" },
  { left: "79%", top: "85%", size: 3, dur: "21s", delay: "-7s" },
  { left: "88%", top: "68%", size: 2, dur: "15s", delay: "-1s" },
  { left: "93%", top: "92%", size: 2, dur: "23s", delay: "-16s" },
] as const;

const GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

export function CanvasBackground({
  isDark,
  reducedMotion,
}: CanvasBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const handlePointerMove = (e: PointerEvent) => {
      el.style.setProperty("--mx", `${e.clientX}px`);
      el.style.setProperty("--my", `${e.clientY}px`);
      el.style.setProperty("--spot-opacity", "1");
    };

    const handlePointerLeave = () => {
      el.style.setProperty("--spot-opacity", "0");
    };

    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    document.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("blur", handlePointerLeave);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("blur", handlePointerLeave);
    };
  }, []);

  const dotColor = isDark
    ? "rgba(255, 255, 255, 0.055)"
    : "rgba(23, 21, 22, 0.075)";
  const litDotColor = isDark
    ? "rgba(210, 70, 62, 0.34)"
    : "rgba(158, 38, 38, 0.28)";
  const waveDotColor = isDark
    ? "rgba(201, 59, 59, 0.14)"
    : "rgba(158, 38, 38, 0.1)";

  const rootStyle = {
    "--mx": "50%",
    "--my": "45%",
    "--spot-opacity": "0",
  } as CSSProperties;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={rootStyle}
    >
      {/* Aura ambiental con deriva lenta detrás del chat */}
      <div
        className={`absolute left-1/2 top-1/2 w-[min(860px,130vw)] h-[min(620px,110vh)] rounded-full ${
          reducedMotion ? "" : "bg-aura-drift"
        }`}
        style={{
          transform: "translate(-50%, -50%)",
          background: isDark
            ? "radial-gradient(ellipse at center, rgba(168, 42, 42, 0.12) 0%, rgba(168, 42, 42, 0.03) 42%, transparent 72%)"
            : "radial-gradient(ellipse at center, rgba(158, 38, 38, 0.07) 0%, rgba(158, 38, 38, 0.02) 45%, transparent 74%)",
        }}
      />

      {/* Trama de puntos base */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(${dotColor} 1px, transparent 1px)`,
          backgroundSize: "26px 26px",
        }}
      />

      {/* Onda diagonal suave */}
      {!reducedMotion && (
        <div
          className="absolute inset-0 bg-grid-sweep"
          style={{
            backgroundImage: `radial-gradient(${waveDotColor} 1.15px, transparent 1.15px)`,
            backgroundSize: "26px 26px",
          }}
        />
      )}

      {/* Halo interactivo que sigue al cursor */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: "var(--spot-opacity)",
          background: isDark
            ? "radial-gradient(320px circle at var(--mx) var(--my), rgba(196, 52, 52, 0.095), transparent 72%)"
            : "radial-gradient(300px circle at var(--mx) var(--my), rgba(158, 38, 38, 0.06), transparent 72%)",
        }}
      />

      {/* Puntos encendidos bajo el cursor */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: "var(--spot-opacity)",
          backgroundImage: `radial-gradient(${litDotColor} 1.25px, transparent 1.25px)`,
          backgroundSize: "26px 26px",
          WebkitMaskImage:
            "radial-gradient(200px circle at var(--mx) var(--my), #000 0%, transparent 75%)",
          maskImage:
            "radial-gradient(200px circle at var(--mx) var(--my), #000 0%, transparent 75%)",
        }}
      />

      {/* Micro-partículas pixeladas flotantes */}
      {!reducedMotion &&
        BG_MOTES.map((m, idx) => (
          <span
            key={idx}
            className="absolute bg-mote"
            style={{
              left: m.left,
              top: m.top,
              width: `${m.size}px`,
              height: `${m.size}px`,
              backgroundColor: isDark ? "#C93B3B" : "#9E2626",
              animationDuration: m.dur,
              animationDelay: m.delay,
            }}
          />
        ))}

      {/* Textura de grano mate */}
      <div
        className="absolute inset-0"
        style={{
          opacity: isDark ? 0.035 : 0.025,
          backgroundImage: GRAIN_DATA_URI,
        }}
      />
    </div>
  );
}
