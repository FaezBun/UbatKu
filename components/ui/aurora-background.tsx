"use client";

// Aceternity UI "Aurora Background" — https://ui.aceternity.com/components/aurora-background
// Rewritten for UbatKu (3 Dec, after user feedback): the original technique
// (invert filter + corner radial mask) made the teal palette render as warm
// orange and only in the top-right corner. This version paints soft teal
// radial gradients directly across the whole page and slowly drifts them
// (background-position animation, ~40s loop) — visible, gentle, print-safe,
// and paused for prefers-reduced-motion (globals.css .aurora-layer).
import { cn } from "@/lib/utils";
import React, { ReactNode } from "react";

interface AuroraBackgroundProps extends React.HTMLProps<HTMLDivElement> {
  children: ReactNode;
}

export const AuroraBackground = ({
  className,
  children,
  ...props
}: AuroraBackgroundProps) => {
  return (
    <div
      className={cn(
        "relative min-h-screen bg-teal-50 print:bg-white print:min-h-0",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden print:hidden"
      >
        <div className="aurora-layer animate-aurora absolute -inset-[60%] [background-image:radial-gradient(closest-side,rgba(13,148,136,0.28),transparent),radial-gradient(closest-side,rgba(94,234,212,0.22),transparent),radial-gradient(closest-side,rgba(153,246,228,0.25),transparent)] [background-position:20%_30%,80%_20%,55%_85%] [background-size:60%_70%,45%_55%,70%_80%] [background-repeat:no-repeat]" />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
};
