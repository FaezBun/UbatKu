// UbatKu — honest indeterminate progress while the label is read: no
// fabricated percentage, no fake countdown. Motion is disabled for
// prefers-reduced-motion; the status text still explains the wait.
export function IndeterminateProgress({ label }: { label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      className="mt-3 h-3 w-full overflow-hidden rounded-full border-2 border-teal-900/30 bg-teal-100"
    >
      <div className="h-full w-1/3 rounded-full bg-teal-700 animate-[ubatku-progress_1.4s_ease-in-out_infinite] motion-reduce:w-full motion-reduce:animate-none motion-reduce:bg-teal-300" />
    </div>
  );
}
