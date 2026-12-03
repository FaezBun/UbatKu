"use client";

// UbatKu — FE-05 WhatsApp preview: shows the EXACT outgoing message — the
// same string the parent URL-encoded into the wa.me link — so the user can
// review it before choosing to open WhatsApp. No auto-send, no auto-open:
// the only exit to WhatsApp is the user-triggered link at the bottom.
import { useEffect, useRef } from "react";
import { MessageCircle, X } from "lucide-react";
import { useLang } from "./lang-provider";

export function WhatsAppPreview({
  text,
  href,
  contentLangName,
  open,
  onClose,
}: {
  /** Raw outgoing text — identical to what encodeURIComponent() encodes. */
  text: string;
  /** The wa.me link built from that same text. */
  href: string;
  /** Localized name of the message's content language (FE-07). */
  contentLangName: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={t.waPreviewTitle}
      className="m-auto w-[min(94vw,560px)] rounded-2xl border-2 border-teal-900 bg-white p-0 backdrop:bg-black/70 print:hidden"
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-teal-900/15 px-4 py-3">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold text-teal-900">
          <MessageCircle
            className="h-6 w-6 text-green-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.waPreviewTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-teal-800/60 bg-white text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          aria-label={t.tutup}
        >
          <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
        </button>
      </div>
      {/* Focusable scroll region (PhotoViewer pattern): keyboard users can
          scroll the message with arrow keys from the Close button. */}
      <div
        tabIndex={0}
        role="region"
        aria-label={t.waPreviewTitle}
        className="max-h-[60vh] overflow-y-auto p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
      >
        {/* Raw text exactly as it will be sent — newlines, emoji and the
            WhatsApp *bold* markers all visible. whitespace-pre-wrap keeps
            the line structure; break-words keeps long names inside. */}
        <pre className="whitespace-pre-wrap break-words font-sans text-base leading-relaxed text-gray-900">
          {text}
        </pre>
        <p className="mt-2 text-sm font-semibold text-teal-800">
          {t.mesejBahasa.replace("{lang}", contentLangName)}
        </p>
        <p className="mt-1 text-sm text-gray-600">{t.waBoldNote}</p>
        <p className="mt-1 text-sm font-medium text-amber-800">
          {t.waPrivacyNote}
        </p>
      </div>
      <div className="border-t-2 border-teal-900/15 p-4">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-green-800 bg-green-700 px-5 py-3 text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(22,101,52,0.4)] transition-transform hover:bg-green-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-900"
        >
          <MessageCircle className="h-6 w-6" strokeWidth={2.5} aria-hidden />{" "}
          {t.waOpen}
        </a>
      </div>
    </dialog>
  );
}
