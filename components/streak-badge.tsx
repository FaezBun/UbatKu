"use client";

// Circular streak badge for the calendar month header: the orange fire
// animation (LottieFiles "fire-streak-orange", saved under assets/lottie)
// plays as the background and the streak number is layered on top.
// Display-only (the old pill was not interactive); the visible flame and
// number are decorative to assistive tech and the accessible name reads the
// localized description, e.g. "3 hari berturut-turut" / "3-day streak".
// Reduced motion shows the asset's first frame, paused (no playback), and
// the animation never autoplays before the preference is known.
import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { Lottie } from "lottie-react";
import fireStreak from "@/assets/lottie/fire-streak-orange.json";

export function StreakBadge({
  streak,
  label,
}: {
  streak: number;
  label: string;
}) {
  // null = preference not read yet (SSR/pre-hydration): render a static
  // placeholder so reduced-motion users never see a frame of autoplay.
  const [reduced, setReduced] = useState<boolean | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // Keep the circle reserved while a trailing digit could change width.
  const numberSize =
    streak >= 100
      ? "text-sm sm:text-base"
      : streak >= 10
        ? "text-base sm:text-lg"
        : "text-lg sm:text-xl";

  return (
    <span
      role="img"
      aria-label={label}
      className="relative inline-flex h-12 w-12 shrink-0 items-center justify-center sm:h-14 sm:w-14"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full bg-orange-100"
      >
        {reduced === null ? (
          // Stable placeholder until the motion preference is known.
          <Flame
            className="h-7 w-7 text-orange-500 sm:h-8 sm:w-8"
            strokeWidth={2.25}
          />
        ) : (
          <Lottie
            key={reduced ? "static" : "animated"}
            src={fireStreak}
            loop={!reduced}
            autoplay={!reduced}
            rendererSettings={{ preserveAspectRatio: "xMidYMid slice" }}
            className="h-full w-full"
          />
        )}
      </span>
      <span
        aria-hidden="true"
        className={`relative z-10 font-display font-bold leading-none text-white [text-shadow:0_0_1px_#7c2d12,0_0_3px_#7c2d12,0_1px_2px_rgba(124,45,18,0.95),0_-1px_2px_rgba(124,45,18,0.95),1px_0_2px_rgba(124,45,18,0.95),-1px_0_2px_rgba(124,45,18,0.95)] ${numberSize}`}
      >
        {streak}
      </span>
    </span>
  );
}
