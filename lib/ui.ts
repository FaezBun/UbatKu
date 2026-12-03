// UbatKu — shared control styles. One source so every page gets the same
// treatment: 18px input text, ≥44px targets, 2px borders for low vision,
// visible keyboard focus rings, and the tactile hard-shadow press
// (border-2 + offset shadow that flattens on active) — high-contrast
// structure that stays easy to see for aging eyes on the teal aurora.
// Body font = Atkinson (via globals.css); headings use `font-display`.

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900";

export const inputCls =
  "w-full rounded-lg border-2 border-teal-800/70 bg-white px-4 py-3 text-lg text-gray-900 placeholder:text-gray-600 focus:border-teal-600 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900";

export const labelCls = "mb-1 block text-base font-semibold text-teal-900";

export const hintCls = "text-sm text-gray-600";

export const cardCls =
  "rounded-2xl border-2 border-teal-900/80 bg-white p-5 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)] print:shadow-none";

export const btnPrimary = `w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-6 py-4 text-center text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 ${focusRing}`;

export const btnSecondary = `w-full rounded-xl border-2 border-teal-800 bg-white px-6 py-4 text-center text-lg font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.25)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 ${focusRing}`;

export const btnDanger = `w-full rounded-xl border-2 border-red-800/80 bg-white px-6 py-4 text-center text-lg font-semibold text-red-700 shadow-[3px_3px_0_0_rgba(153,27,27,0.25)] transition-transform hover:bg-red-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 ${focusRing}`;
