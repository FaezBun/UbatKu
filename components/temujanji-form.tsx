"use client";

// UbatKu — appointment form (add/edit/remove) with optional card scanning,
// rebuilt for FE-06 on the native <dialog> (focus containment, Escape,
// inert background, focus returns to the invoker — same pattern as
// PhotoViewer). Every field is labelled, errors are announced, removal
// requires an inline two-step confirmation, and closing with unsaved
// changes asks before discarding. Saves via PATCH (no LLM cost unless the
// card scan is used).
import { useEffect, useRef, useState } from "react";
import { Calendar, Camera, ImagePlus, Pencil, X } from "lucide-react";
import { fileToCompressedBase64 } from "@/lib/image";
import { apiErrorText } from "@/lib/i18n";
import { inputCls, labelCls } from "@/lib/ui";
import { useLang } from "./lang-provider";
import type { Rekod, Temujanji } from "@/shared/types";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function TemujanjiForm({
  rekod,
  onClose,
  onSaved,
}: {
  rekod: Rekod;
  /** Close without saving — parent keeps its state unchanged. */
  onClose: () => void;
  /** A save/remove succeeded — parent refetches and shows a status. */
  onSaved: (savedTarikh: string | null) => void;
}) {
  const { lang, t } = useLang();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const removeBtnRef = useRef<HTMLButtonElement>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const discardCancelRef = useRef<HTMLButtonElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef(false);
  const removeRef = useRef(false);

  const existing = rekod.extraction.temujanji;
  const [tarikh, setTarikh] = useState(existing?.tarikh ?? "");
  const [masa, setMasa] = useState(existing?.masa ?? "");
  const [klinik, setKlinik] = useState(existing?.klinik ?? "");
  const [doktor, setDoktor] = useState(existing?.doktor ?? "");
  const [nota, setNota] = useState(existing?.nota ?? "");
  const [busy, setBusy] = useState<"scan" | "save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [dateInvalid, setDateInvalid] = useState(false);
  const [fromCard, setFromCard] = useState(false);
  const [cardName, setCardName] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty =
    tarikh !== (existing?.tarikh ?? "") ||
    masa !== (existing?.masa ?? "") ||
    klinik !== (existing?.klinik ?? "") ||
    doktor !== (existing?.doktor ?? "") ||
    nota !== (existing?.nota ?? "");

  // Mount = open (parent conditionally renders the form). Native dialog
  // gives Escape + inert background + focus containment; close() before
  // unmount returns focus to the invoker. Guard against StrictMode's
  // double-invoked effects — a second showModal() on an open dialog throws.
  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  const requestClose = () => {
    if (busy) return; // never close while a save/remove is in flight
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    dialogRef.current?.close();
  };

  // Esc on a native dialog fires "cancel" then "close"; intercept cancel so
  // unsaved changes are not silently discarded. Collapse any open remove
  // confirmation so the two panels never stack.
  const onCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (busy) e.preventDefault();
    else if (dirty) {
      e.preventDefault();
      setConfirmRemove(false);
      setConfirmDiscard(true);
    }
  };

  const discardAndClose = () => {
    setConfirmDiscard(false);
    dialogRef.current?.close();
  };

  const patch = async (temujanji: Temujanji | null) => {
    const res = await fetch(`/api/rekod/${rekod.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        extraction: { ...rekod.extraction, temujanji },
        jadual: rekod.jadual,
      }),
    });
    if (!res.ok) throw new Error("save failed");
  };

  const save = async () => {
    if (saveRef.current) return;
    if (!tarikh) {
      // Inline field error + focus (single announcement; no duplicate alert).
      setDateInvalid(true);
      dateRef.current?.focus();
      return;
    }
    saveRef.current = true;
    setBusy("save");
    setError(null);
    setStatus(null);
    try {
      await patch({
        tarikh,
        masa: masa || null,
        klinik: klinik || null,
        doktor: doktor || null,
        nota: nota || null,
      });
      dialogRef.current?.close();
      onSaved(tarikh);
    } catch {
      setError(t.failed);
      setBusy(null);
    } finally {
      saveRef.current = false;
    }
  };

  const doRemove = async () => {
    if (removeRef.current) return;
    removeRef.current = true;
    setBusy("remove");
    setError(null);
    try {
      await patch(null);
      dialogRef.current?.close();
      onSaved(null);
    } catch {
      setError(t.failed);
      setConfirmRemove(false);
      // The focused "Ya, buang" button just unmounted — return focus to a
      // stable control inside the dialog (the remove button).
      removeBtnRef.current?.focus();
      setBusy(null);
    } finally {
      removeRef.current = false;
    }
  };

  const pickCardFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (
      file.size === 0 ||
      (!ALLOWED_TYPES.has(file.type) && file.type !== "")
    ) {
      setError(t.gambarTidakSah);
      return;
    }
    setBusy("scan");
    try {
      const image = await fileToCompressedBase64(file);
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          imageBase64: image.imageBase64,
          mimeType: image.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(apiErrorText(t, data?.error?.code));
        return;
      }
      const found: Temujanji | null = data?.temujanji ?? null;
      if (!found || !found.tarikh) {
        setError(t.kadTakJumpa);
        return;
      }
      setTarikh(found.tarikh);
      setMasa(found.masa ?? "");
      setKlinik(found.klinik ?? "");
      setDoktor(found.doktor ?? "");
      // note: keep the user's existing note (FE-02 behaviour)
      setDateInvalid(false);
      setFromCard(true);
      setCardName(found.namaPesakit ?? null);
    } catch {
      setError(t.masalahRangkaian);
    } finally {
      setBusy(null);
    }
  };

  // Reset the input after handling so selecting the SAME file again still
  // fires onChange (browsers skip duplicate selections otherwise).
  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    await pickCardFile(file);
  };

  const nameMismatch =
    cardName && cardName.trim() && cardName.trim() !== rekod.nama.trim();

  const removeContext = existing
    ? `${formatTarikhLocal(existing.tarikh)}${existing.klinik ? ` (${existing.klinik})` : ""}`
    : "";

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={onCancel}
      aria-labelledby="temujanji-form-title"
      className="m-auto max-h-[92vh] w-[min(94vw,34rem)] overflow-y-auto rounded-2xl border-2 border-teal-900 bg-white p-0 backdrop:bg-black/70 print:hidden sm:p-0"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="temujanji-form-title"
              className="font-display flex items-center gap-2 text-xl font-bold text-teal-900"
            >
              <Calendar
                className="h-6 w-6 text-teal-700"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {existing ? t.suntingTemujanji : t.tambahTemujanji}
            </h2>
            <p className="mt-1 text-base font-semibold text-teal-800">
              {t.pesakitLabel}: {rekod.nama}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={busy !== null}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-teal-800/60 bg-white text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:opacity-40"
            aria-label={t.tutup}
          >
            <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
          >
            {error}
          </p>
        )}
        {status && (
          <p
            role="status"
            className="mt-3 rounded-lg border-2 border-teal-700 bg-teal-50 p-3 text-base text-teal-900"
          >
            {status}
          </p>
        )}
        {busy && (
          <p
            role="status"
            className="mt-3 text-base font-semibold text-teal-800"
          >
            {busy === "scan"
              ? t.reading
              : busy === "save"
                ? t.menyimpanTemu
                : t.membuangTemu}
          </p>
        )}
        {fromCard && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-base text-amber-900">
            <Pencil
              className="mt-1 h-5 w-5 shrink-0 text-amber-700"
              strokeWidth={2.5}
              aria-hidden
            />
            <span>{t.kadDiisi}</span>
          </p>
        )}
        {nameMismatch && (
          <p className="mt-3 rounded-lg border-2 border-amber-600 bg-amber-100 p-3 text-base font-medium text-amber-900">
            {t.kadNamaLain
              .replace("{a}", cardName ?? "")
              .replace("{b}", rekod.nama)}
          </p>
        )}

        {/* Dual inputs: on Android 14+ a capture-only input opens the
            camera without a library option (scan-client documents this) —
            the MySejahtera screenshot hint needs the gallery input. */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => cameraRef.current?.click()}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-teal-800 bg-teal-700 px-4 py-3 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Camera className="h-6 w-6" strokeWidth={2.5} aria-hidden />
            {t.ambilGambar}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => galleryRef.current?.click()}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-dashed border-teal-700 bg-white px-4 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <ImagePlus className="h-6 w-6" strokeWidth={2.5} aria-hidden />
            {t.pilihGambar}
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-600">{t.imbasKadHint}</p>
        <input
          ref={cameraRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={onFileChange}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={onFileChange}
        />

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="temu-tarikh">
              {t.date}
            </label>
            <input
              id="temu-tarikh"
              ref={dateRef}
              type="date"
              autoFocus
              aria-invalid={dateInvalid}
              aria-describedby={dateInvalid ? "temu-tarikh-error" : undefined}
              className={inputCls}
              value={tarikh}
              onChange={(e) => {
                setTarikh(e.target.value);
                setDateInvalid(false);
              }}
            />
            {dateInvalid && (
              <p id="temu-tarikh-error" className="mt-1 text-base text-red-800">
                {t.tarikhDiperlukan}
              </p>
            )}
          </div>
          <div>
            <label className={labelCls} htmlFor="temu-masa">
              {t.time}
            </label>
            <input
              id="temu-masa"
              type="time"
              className={inputCls}
              value={masa}
              onChange={(e) => setMasa(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="temu-klinik">
              {t.clinic}
            </label>
            <input
              id="temu-klinik"
              className={inputCls}
              value={klinik}
              onChange={(e) => setKlinik(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="temu-doktor">
              {t.doctor}
            </label>
            <input
              id="temu-doktor"
              className={inputCls}
              value={doktor}
              onChange={(e) => setDoktor(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="temu-nota">
              {t.notes}
            </label>
            <input
              id="temu-nota"
              className={inputCls}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={save}
            className="flex-1 rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {busy === "save" ? t.menyimpanTemu : t.simpanTemujanji}
          </button>
          {existing && (
            <button
              ref={removeBtnRef}
              type="button"
              disabled={busy !== null}
              onClick={() => {
                setConfirmRemove(true);
                // APG: initial focus goes to the LEAST destructive action
                // for an irreversible operation — the user must actively
                // move to "Ya, buang" to confirm.
                window.setTimeout(() => confirmCancelRef.current?.focus(), 0);
              }}
              className="rounded-xl border-2 border-red-800/80 bg-white px-5 py-3 text-base font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
            >
              {busy === "remove" ? t.membuangTemu : t.buangTemujanji}
            </button>
          )}
        </div>

        {/* Inline two-step confirmation for removal (WCAG 3.3.4 / G168):
            states exactly what will be removed; focus starts on the action
            so keyboard users read the context before confirming. role=group
            (not alertdialog): the native dialog already owns the modal. */}
        {confirmRemove && (
          <div
            role="group"
            aria-label={t.buangPengesahan}
            className="mt-4 rounded-xl border-2 border-red-800/70 bg-red-50 p-4"
          >
            <p className="text-base font-semibold text-red-900">
              {t.buangPengesahan} {removeContext}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy !== null}
                onClick={doRemove}
                className="rounded-xl border-2 border-red-800 bg-red-700 px-5 py-3 text-base font-semibold text-white hover:bg-red-800 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
              >
                {busy === "remove" ? t.membuangTemu : t.yaBuang}
              </button>
              <button
                ref={confirmCancelRef}
                type="button"
                autoFocus
                disabled={busy !== null}
                onClick={() => {
                  setConfirmRemove(false);
                  removeBtnRef.current?.focus();
                }}
                className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.batal}
              </button>
            </div>
          </div>
        )}

        {/* Closing with unsaved changes: confirm before discarding (COGA
            data-loss guidance). */}
        {confirmDiscard && (
          <div
            role="group"
            aria-label={t.buangPerubahan}
            className="mt-4 rounded-xl border-2 border-amber-700 bg-amber-50 p-4"
          >
            <p className="text-base font-semibold text-amber-900">
              {t.buangPerubahan}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={discardAndClose}
                className="rounded-xl border-2 border-amber-800 bg-amber-400 px-5 py-3 text-base font-semibold text-amber-950 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
              >
                {t.yaTutup}
              </button>
              <button
                ref={discardCancelRef}
                type="button"
                autoFocus
                onClick={() => {
                  setConfirmDiscard(false);
                  // The focused panel just unmounted — return focus to the
                  // form's first field.
                  dateRef.current?.focus();
                }}
                className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.kembaliEdit}
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

// Local copy so this module stays self-contained (lib/format is a 12-line
// helper; date display stays DD-MM-YYYY).
function formatTarikhLocal(tarikh: string): string {
  const m = tarikh?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : (tarikh ?? "");
}
