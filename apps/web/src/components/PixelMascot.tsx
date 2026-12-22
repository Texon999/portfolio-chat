import { useCallback, useEffect, useRef, useState } from "react";
import type { MascotMood } from "../types/api";

const CLAWD_WIDTH = 52;

interface PixelMascotProps {
  mood: MascotMood;
  bubbleText: string;
  onInteract: () => void;
  reducedMotion: boolean;
  isDark: boolean;
  forceCool?: boolean;
}

type MascotExpression = "neutral" | "blink" | "squint" | "happy" | "cool";
type BubbleAlign = "left" | "center" | "right";

export function PixelMascot({
  mood,
  bubbleText,
  onInteract,
  reducedMotion,
  isDark,
  forceCool = false,
}: PixelMascotProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isHopping, setIsHopping] = useState(false);
  const [isMovingCss, setIsMovingCss] = useState(false);
  const [bubbleAlign, setBubbleAlign] = useState<BubbleAlign>("left");

  const trackRef = useRef<HTMLDivElement | null>(null);
  const moverRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef(0);
  const dirRef = useRef(1);
  const initializedRef = useRef(false);
  const pauseUntilRef = useRef(0);
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canWalkRef = useRef(true);
  const reducedMotionRef = useRef(reducedMotion);

  canWalkRef.current = !reducedMotion && !isHovered && mood === "idle";
  reducedMotionRef.current = reducedMotion;

  const updateBubbleAlignment = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const maxX = Math.max(1, track.clientWidth - CLAWD_WIDTH);
    const ratio = posRef.current / maxX;
    if (ratio < 0.28) {
      setBubbleAlign("left");
    } else if (ratio > 0.72) {
      setBubbleAlign("right");
    } else {
      setBubbleAlign("center");
    }
  }, []);

  // Patrullaje fluido a 60fps vía requestAnimationFrame
  useEffect(() => {
    const track = trackRef.current;
    const mover = moverRef.current;
    if (!track || !mover) return undefined;

    const getMaxX = () => Math.max(0, track.clientWidth - CLAWD_WIDTH);

    if (!initializedRef.current) {
      initializedRef.current = true;
      posRef.current = Math.round(getMaxX() * 0.22);
    } else {
      posRef.current = Math.min(posRef.current, getMaxX());
    }
    mover.style.transform = `translate3d(${posRef.current.toFixed(2)}px, 0, 0)`;

    const handleResize = () => {
      const clamped = Math.min(Math.max(0, posRef.current), getMaxX());
      posRef.current = clamped;
      mover.style.transform = `translate3d(${clamped.toFixed(2)}px, 0, 0)`;
      updateBubbleAlignment();
    };
    window.addEventListener("resize", handleResize);

    if (reducedMotion) {
      setIsMovingCss(false);
      return () => window.removeEventListener("resize", handleResize);
    }

    let rafId: number | null = null;
    let lastTime = performance.now();
    let movingState = false;
    let nextPauseAt = lastTime + 5200 + Math.random() * 3400;
    const speedPxPerSec = 26;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const maxX = getMaxX();
      const allowed = canWalkRef.current && maxX > 4;

      if (!allowed) {
        if (movingState) {
          movingState = false;
          setIsMovingCss(false);
        }
        nextPauseAt = Math.max(nextPauseAt, now + 1800);
      } else if (now < pauseUntilRef.current) {
        if (movingState) {
          movingState = false;
          setIsMovingCss(false);
        }
      } else {
        if (!movingState) {
          movingState = true;
          setIsMovingCss(true);
        }

        let nextX = posRef.current + dirRef.current * speedPxPerSec * dt;
        if (nextX >= maxX) {
          nextX = maxX;
          dirRef.current = -1;
          pauseUntilRef.current = now + 2200 + Math.random() * 1400;
          nextPauseAt = pauseUntilRef.current + 5200 + Math.random() * 3400;
        } else if (nextX <= 0) {
          nextX = 0;
          dirRef.current = 1;
          pauseUntilRef.current = now + 2200 + Math.random() * 1400;
          nextPauseAt = pauseUntilRef.current + 5200 + Math.random() * 3400;
        } else if (now >= nextPauseAt) {
          pauseUntilRef.current = now + 2400 + Math.random() * 1600;
          nextPauseAt = pauseUntilRef.current + 5000 + Math.random() * 3600;
        }

        posRef.current = nextX;
        mover.style.transform = `translate3d(${nextX.toFixed(2)}px, 0, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, updateBubbleAlignment]);

  // Parpadeo natural periódico
  useEffect(() => {
    if (reducedMotion) return undefined;
    let blinkTimeout: number | null = null;
    const id = window.setInterval(() => {
      setIsBlinking(true);
      blinkTimeout = window.setTimeout(() => setIsBlinking(false), 155);
    }, 3900);
    return () => {
      window.clearInterval(id);
      if (blinkTimeout !== null) window.clearTimeout(blinkTimeout);
    };
  }, [reducedMotion]);

  // Salto elástico cuando recibe una respuesta exitosa
  useEffect(() => {
    if (mood !== "happy" || reducedMotion) return;
    setIsHopping(true);
    if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
    hopTimerRef.current = setTimeout(() => setIsHopping(false), 480);
  }, [mood, reducedMotion]);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
    };
  }, []);

  const activeBubble = bubbleText || (mood === "loading" ? "..." : "");

  useEffect(() => {
    if (activeBubble) updateBubbleAlignment();
  }, [activeBubble, updateBubbleAlignment]);

  const handleClick = () => {
    if (!reducedMotionRef.current) {
      setIsHopping(false);
      requestAnimationFrame(() => {
        setIsHopping(true);
        if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
        hopTimerRef.current = setTimeout(() => setIsHopping(false), 480);
      });
    }
    pauseUntilRef.current = performance.now() + 2600;
    onInteract();
  };

  let expression: MascotExpression = "neutral";
  if (forceCool) {
    expression = "cool";
  } else if (mood === "happy" || isHopping) {
    expression = "happy";
  } else if (mood === "loading" || mood === "warn") {
    expression = "squint";
  } else if (isBlinking) {
    expression = "blink";
  }

  const bubbleAlignClass =
    bubbleAlign === "left"
      ? "left-0"
      : bubbleAlign === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  const isWalking = isMovingCss && !reducedMotion && !isHopping;

  return (
    <div className="relative w-full h-[52px] mb-[-1px] z-20 select-none shrink-0">
      <div
        ref={trackRef}
        className="pointer-events-none absolute inset-y-0 left-4 right-4 sm:left-6 sm:right-6"
      >
        <div
          ref={moverRef}
          className="absolute bottom-0 left-0 pointer-events-auto will-change-transform"
          style={{ width: `${CLAWD_WIDTH}px` }}
        >
          {activeBubble && (
            <div
              role="status"
              aria-live="polite"
              className={`absolute bottom-[calc(100%+7px)] ${bubbleAlignClass} max-w-[calc(100vw-3rem)] truncate whitespace-nowrap px-2.5 py-1.5 rounded-md border font-pixel text-[9px] leading-none shadow-lg animate-mascot-pop pointer-events-none`}
              style={{
                backgroundColor: isDark ? "#17171B" : "#FFFFFF",
                borderColor: isDark ? "#322929" : "#DFD6D6",
                color: isDark ? "#F2EFEF" : "#171516",
              }}
            >
              {activeBubble}
            </div>
          )}

          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 w-10 h-[3px] rounded-full blur-[2px] ${
              isHopping
                ? "clawd-shadow-hop"
                : isWalking
                  ? "clawd-shadow-walk"
                  : ""
            }`}
            style={{
              backgroundColor: isDark
                ? "rgba(0, 0, 0, 0.7)"
                : "rgba(23, 21, 22, 0.25)",
            }}
          />

          <button
            type="button"
            onClick={handleClick}
            onMouseEnter={() => {
              setIsHovered(true);
              updateBubbleAlignment();
            }}
            onMouseLeave={() => setIsHovered(false)}
            aria-label="Interactuar con la mascota pixelada"
            title="Haz clic para saludar"
            className={`relative block w-[52px] h-[36px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8752A] rounded-sm cursor-pointer origin-bottom ${
              isHopping
                ? "clawd-hop"
                : isWalking
                  ? "clawd-walk-waddle"
                  : !reducedMotion
                    ? "clawd-breathe"
                    : ""
            }`}
          >
            <svg
              width="52"
              height="36"
              viewBox="0 0 26 18"
              shapeRendering="crispEdges"
              style={{ imageRendering: "pixelated" }}
              aria-hidden="true"
              className="block overflow-visible"
            >
              <g className={isWalking ? "clawd-leg-a" : ""} fill="#E8752A">
                <rect x="5" y="12" width="2" height="6" />
                <rect x="19" y="12" width="2" height="6" />
              </g>

              <g className={isWalking ? "clawd-leg-b" : ""} fill="#E8752A">
                <rect x="9" y="12" width="2" height="6" />
                <rect x="15" y="12" width="2" height="6" />
              </g>

              <g className={isWalking ? "clawd-arm-a" : ""} fill="#E8752A">
                <rect x="1" y="7" width="3" height="3" />
              </g>

              <g className={isWalking ? "clawd-arm-b" : ""} fill="#E8752A">
                <rect x="22" y="7" width="3" height="3" />
              </g>

              <rect x="3" y="2" width="20" height="12" fill="#E8752A" />

              {expression === "neutral" && (
                <g fill="#141212">
                  <rect x="7" y="6" width="2" height="4" />
                  <rect x="17" y="6" width="2" height="4" />
                </g>
              )}

              {expression === "blink" && (
                <g fill="#141212">
                  <rect x="6" y="8" width="3" height="1" />
                  <rect x="17" y="8" width="3" height="1" />
                </g>
              )}

              {expression === "squint" && (
                <g fill="#141212">
                  <rect x="6" y="7" width="4" height="1" />
                  <rect x="9" y="8" width="1" height="2" />
                  <rect x="16" y="7" width="4" height="1" />
                  <rect x="16" y="8" width="1" height="2" />
                </g>
              )}

              {expression === "happy" && (
                <g fill="#141212">
                  <rect x="6" y="6" width="2" height="1" />
                  <rect x="7" y="7" width="2" height="1" />
                  <rect x="8" y="8" width="2" height="1" />
                  <rect x="7" y="9" width="2" height="1" />
                  <rect x="6" y="10" width="2" height="1" />

                  <rect x="18" y="6" width="2" height="1" />
                  <rect x="17" y="7" width="2" height="1" />
                  <rect x="16" y="8" width="2" height="1" />
                  <rect x="17" y="9" width="2" height="1" />
                  <rect x="18" y="10" width="2" height="1" />
                </g>
              )}

              {expression === "cool" && (
                <g transform="scale(0.5)">
                  <g fill="#141212">
                    <rect x="4" y="9" width="44" height="3" />
                    <rect x="6" y="12" width="18" height="6" />
                    <rect x="8" y="18" width="14" height="2" />
                    <rect x="28" y="12" width="18" height="6" />
                    <rect x="30" y="18" width="14" height="2" />
                  </g>
                  <g fill="#FFFFFF">
                    <rect x="8" y="12" width="2" height="2" />
                    <rect x="12" y="12" width="2" height="2" />
                    <rect x="10" y="14" width="2" height="2" />
                    <rect x="14" y="14" width="2" height="2" />
                    <rect x="12" y="16" width="2" height="2" />

                    <rect x="30" y="12" width="2" height="2" />
                    <rect x="34" y="12" width="2" height="2" />
                    <rect x="32" y="14" width="2" height="2" />
                    <rect x="36" y="14" width="2" height="2" />
                    <rect x="34" y="16" width="2" height="2" />
                  </g>
                </g>
              )}
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
