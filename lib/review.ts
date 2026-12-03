// UbatKu — FE-03 review gate (client-side only).
// An acknowledgement is valid only for the exact name/dose/frequency content
// it was given: keying it to item id + content means any edit naturally
// un-checks that medicine, a re-scan or restored draft starts unreviewed, and
// nothing is sent to the backend (the { extraction, lang } contract is
// unchanged — no invented verification metadata).
import type { ExtractionResult, UbatItem } from "../shared/types";

/** Acknowledgement key: item id + the three fields the user must verify. */
export function itemKey(item: UbatItem): string {
  return JSON.stringify([item.id, item.namaLabel, item.dos, item.kekerapan]);
}

const APPT_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Shape + real calendar date (rejects 2027-02-31 etc.). */
export function isValidIsoDate(value: string): boolean {
  if (!APPT_DATE.test(value)) return false;
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime())) return false;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` ===
    value
  );
}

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
      // A blank required field can never be "reviewed", even if a stale
      // acknowledgement key was left behind by an edit-then-revert.
      acked: missing.length === 0 && acked[itemKey(item)] === true,
      missing,
    };
  });
  const allAcked = perItem.length > 0 && perItem.every((r) => r.acked);
  const anyMissing = perItem.some((r) => r.missing.length > 0);
  const appointmentDateValid = extraction.temujanji
    ? isValidIsoDate(extraction.temujanji.tarikh)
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

export type ReviewProblemReason = "patient" | "field" | "ack" | "date";

export interface ReviewProblem {
  /** Stable DOM id of the control the user must fix. */
  elementId: string;
  reason: ReviewProblemReason;
}

/**
 * The first actionable problem in the same order as the submission gate:
 * patient name → first empty required medicine field → first unacknowledged
 * medicine → appointment date. Returns null when the gate would pass.
 */
export function firstReviewProblem(
  extraction: ExtractionResult,
  acked: Record<string, boolean>,
  options?: { patientName?: string; patientInputId?: string },
): ReviewProblem | null {
  if (options?.patientInputId && !String(options.patientName ?? "").trim()) {
    return { elementId: options.patientInputId, reason: "patient" };
  }

  for (const item of extraction.items) {
    if (!item.namaLabel.trim()) {
      return { elementId: `${item.id}-nama`, reason: "field" };
    }
    if (!item.dos.trim()) {
      return { elementId: `${item.id}-dos`, reason: "field" };
    }
    if (!item.kekerapan.trim()) {
      return { elementId: `${item.id}-kekerapan`, reason: "field" };
    }
  }

  const status = reviewStatus(extraction, acked);
  const unacked = extraction.items.find(
    (_, index) => !status.perItem[index].acked,
  );
  if (unacked) {
    return { elementId: `${unacked.id}-ack`, reason: "ack" };
  }

  if (extraction.temujanji && !isValidIsoDate(extraction.temujanji.tarikh)) {
    return { elementId: "temujanji-tarikh", reason: "date" };
  }

  return null;
}

/**
 * Move focus to the offending control, then centre it so the fixed bottom
 * navigation cannot cover it. `focus({ preventScroll: true })` plus a single
 * frame avoids the browser's nearest-edge scroll fighting the centred one.
 */
export function focusReviewProblem(problem: ReviewProblem | null): void {
  if (!problem) return;
  const el = document.getElementById(problem.elementId);
  if (!el) return;
  el.focus({ preventScroll: true });
  requestAnimationFrame(() => {
    el.scrollIntoView({ block: "center", inline: "nearest" });
  });
}
