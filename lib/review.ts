// UbatKu — FE-03 review gate (client-side only).
// An acknowledgement is valid only for the exact name/dose/frequency content
// it was given: keying it to item id + content means any edit naturally
// un-checks that medicine, a re-scan or restored draft starts unreviewed, and
// nothing is sent to the backend (the { extraction, lang } contract is
// unchanged — no invented verification metadata).
import type { ExtractionResult, UbatItem } from "../shared/types";

/** Acknowledgement key: item id + the three fields the user must verify. */
export function itemKey(item: UbatItem): string {
  return `${item.id}::${item.namaLabel}::${item.dos}::${item.kekerapan}`;
}

const APPT_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface ItemReview {
  key: string;
  acked: boolean;
  /** Empty required fields ("nama" | "dos" | "kekerapan") after trim. */
  missing: string[];
}

export interface ReviewStatus {
  perItem: ItemReview[];
  allAcked: boolean;
  anyMissing: boolean;
  medsCount: number;
  ackedCount: number;
  hasAppointment: boolean;
  appointmentDateValid: boolean;
  /** Submission gate: reviewed medicines OR a valid appointment-only record. */
  ready: boolean;
}

export function reviewStatus(
  extraction: ExtractionResult,
  acked: Record<string, boolean>,
): ReviewStatus {
  const perItem = extraction.items.map((item) => {
    const missing: string[] = [];
    if (!item.namaLabel.trim()) missing.push("nama");
    if (!item.dos.trim()) missing.push("dos");
    if (!item.kekerapan.trim()) missing.push("kekerapan");
    return {
      key: itemKey(item),
      acked: acked[itemKey(item)] === true,
      missing,
    };
  });
  const allAcked = perItem.length > 0 && perItem.every((r) => r.acked);
  const anyMissing = perItem.some((r) => r.missing.length > 0);
  const appointmentDateValid = extraction.temujanji
    ? APPT_DATE.test(extraction.temujanji.tarikh)
    : false;
  const medsOk = perItem.length > 0 && allAcked && !anyMissing;
  // An active appointment always needs a valid date; medicines alone or a
  // valid appointment alone are both legitimate records.
  const ready =
    (medsOk || (perItem.length === 0 && appointmentDateValid)) &&
    (!extraction.temujanji || appointmentDateValid);
  return {
    perItem,
    allAcked,
    anyMissing,
    medsCount: perItem.length,
    ackedCount: perItem.filter((r) => r.acked).length,
    hasAppointment: extraction.temujanji != null,
    appointmentDateValid,
    ready,
  };
}
