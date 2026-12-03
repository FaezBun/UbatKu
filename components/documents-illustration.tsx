// UbatKu — decorative documents/photo illustration for the scan picker tile.
// Native inline SVG (no external illustration package); teal/amber palette so
// it sits inside the approved brand without importing another design system.
export function DocumentsIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* Back sheet, amber accent */}
      <rect
        x="12"
        y="12"
        width="34"
        height="40"
        rx="5"
        fill="#fef3c7"
        stroke="#b45309"
        strokeWidth="2.5"
        transform="rotate(-8 29 32)"
      />
      {/* Front document */}
      <rect
        x="20"
        y="10"
        width="34"
        height="42"
        rx="5"
        fill="#ffffff"
        stroke="#134e4a"
        strokeWidth="2.5"
      />
      {/* Photo / scan motif */}
      <rect
        x="26"
        y="17"
        width="22"
        height="15"
        rx="2.5"
        fill="#ccfbf1"
        stroke="#0f766e"
        strokeWidth="2"
      />
      <circle cx="32.5" cy="22.5" r="2" fill="#0f766e" />
      <path
        d="M26.5 30.5l5.5-5 4.5 4 3.5-3.5 8 8"
        fill="none"
        stroke="#0f766e"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Text lines */}
      <path
        d="M26 39h20M26 44h16M26 49h11"
        stroke="#5eead4"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
