// UbatKu — shared control styles (FE-01). One source so every page gets the
// same treatment: 18px input text, ≥44px targets, 2px borders for low vision,
// and visible keyboard focus rings. Body font = Atkinson (via globals.css);
// headings use the `font-display` utility (Fraunces).

export const inputCls =
  "w-full rounded-lg border-2 border-teal-300 bg-white px-4 py-3 text-lg text-gray-900 placeholder:text-gray-400 focus:border-teal-600 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900";

export const labelCls = "mb-1 block text-base font-semibold text-teal-900";

export const hintCls = "text-sm text-gray-500";

export const cardCls = "rounded-2xl border-2 border-teal-200 bg-white p-5";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900";

export const btnPrimary = `w-full rounded-xl bg-teal-600 px-6 py-4 text-center text-lg font-semibold text-white hover:bg-teal-700 disabled:opacity-40 ${focusRing}`;

export const btnSecondary = `w-full rounded-xl border-2 border-teal-400 bg-white px-6 py-4 text-center text-lg font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-40 ${focusRing}`;

export const btnDanger = `w-full rounded-xl border-2 border-red-300 bg-white px-6 py-4 text-center text-lg font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 ${focusRing}`;
