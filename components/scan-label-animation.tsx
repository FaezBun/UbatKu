"use client";

// UbatKu — decorative scanning illustration for the reading state.
// Inline SVG + CSS only: no Lottie runtime, no layout shifts, no text.
// Geometry follows the exported Lottie static frame, with the asset-designer
// refinements: 40x48 label, three rules, 28x3 beam, 16x5.5 glow, white fill.
import { useId } from "react";

export function ScanLabelAnimation({ className }: { className?: string }) {
  const glowId = `ubatku-scan-glow-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#0d9488" stopOpacity="0.18" />
          <stop offset="0.3" stopColor="#0d9488" stopOpacity="0.13" />
          <stop offset="0.6" stopColor="#0d9488" stopOpacity="0.065" />
          <stop offset="0.85" stopColor="#0d9488" stopOpacity="0.02" />
          <stop offset="1" stopColor="#0d9488" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect
        x="12"
        y="8"
        width="40"
        height="48"
        rx="6"
        fill="#ffffff"
        stroke="#134e4a"
        strokeWidth="2.5"
      />
      <rect x="19" y="21.75" width="24" height="2.5" rx="1.25" fill="#5eead4" />
      <rect x="19" y="30.75" width="24" height="2.5" rx="1.25" fill="#5eead4" />
      <rect x="19" y="39.75" width="15" height="2.5" rx="1.25" fill="#5eead4" />

      {/* Beam + radial glow sweep together; static reduced-motion frame is
          the f48 position, clear of the rule lines. */}
      <g className="ubatku-label-scan-beam">
        <ellipse cx="32" cy="16.5" rx="16" ry="5.5" fill={`url(#${glowId})`} />
        <rect x="18" y="15" width="28" height="3" rx="1.5" fill="#0d9488" />
      </g>
    </svg>
  );
}
