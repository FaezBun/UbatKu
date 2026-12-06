/**
 * UbatKu — Shared contract between backend and frontend.
 * SINGLE SOURCE OF TRUTH. Any change must be agreed by both owners
 * (see prd.md §15 and design.md §4).
 *
 * Backend owns:  app/api/**, lib/ilmu.ts, lib/llm-json.ts, lib/ics.ts
 * Frontend owns: app/** (pages), components/**, lib/i18n.ts, lib/storage.ts
 */

export type Lang = "bm" | "en";
export type Confidence = "high" | "low";

/** One medicine item as read from a label/photo. */
export interface UbatItem {
  id: string; // uuid generated server-side
  namaLabel: string; // text as printed on the label ("Amlodipine 5mg")
  warnaBentuk: string | null; // "putih bulat"
  dos: string; // "1 biji"
  kekerapan: string; // "sekali sehari"
  masaCadangan: string[]; // ["pagi"] — pagi | tengah hari | petang | malam
  arahan: string | null; // "lepas sarapan"
  tempoh: string | null; // "30 hari"
  confidence: Confidence;
}

/** Clinic appointment card data. */
export interface Temujanji {
  tarikh: string; // ISO date "2026-12-15"
  masa: string | null; // "09:30"
  klinik: string | null;
  doktor: string | null;
  nota: string | null;
  /**
   * Patient name as printed on the label/appointment card, if any.
   * Transient: used by the scan flow to prefill the patient-name input;
   * never persisted on Temujanji (the confirmed name is stored as
   * Rekod.nama instead).
   */
  namaPesakit?: string | null;
}

/** Result of POST /api/extract — raw extraction draft, before user confirmation. */
export interface ExtractionResult {
  items: UbatItem[];
  temujanji: Temujanji | null;
  amaranKabur: string[]; // human-readable warnings about unclear label parts
  perluSemak: boolean; // true if any confidence === "low" or amaranKabur non-empty
}

/** One time-of-day group in the generated schedule. */
export interface SlotMasa {
  slot: string; // "Pagi" | "Tengah hari" | "Petang" | "Malam"
  waktuCadangan: string; // "7:00–8:00 pagi, selepas sarapan"
  ubat: {
    id: string;
    namaLabel: string;
    warnaBentuk: string | null;
    dos: string;
  }[];
  peringatan: string; // plain-language action line for this slot
}

/** Plain-language explanation per medicine. */
export interface TeranganUbat {
  fungsiMudah: string; // "Ubat ini membantu menurunkan tekanan darah..."
  tips: string;
  amaran: string; // "Jangan berhenti makan ubat tanpa cakap dengan doktor."
}

/** Result of POST /api/analyze — user-facing schedule. */
export interface Jadual {
  jadualHarian: SlotMasa[];
  teranganUbat: Record<string, TeranganUbat>; // keyed by UbatItem.id
  ringkasan: string; // short summary used for WhatsApp text
  disclaimer: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Standard error envelope for all API endpoints (design.md §5). */
export interface ApiError {
  error: {
    code:
      | "IMAGE_TOO_LARGE"
      | "IMAGE_FORMAT"
      | "OCR_GAGAL"
      | "PARSE_GAGAL"
      | "RATE_LIMITED"
      | "BAD_REQUEST"
      | "NOT_FOUND"
      | "UNAUTHORIZED"
      | "INTERNAL";
    message: string;
  };
}

// ---- Request / response payloads (design.md §5 API contract) ----

export interface ExtractRequest {
  imageBase64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface AnalyzeRequest {
  extraction: ExtractionResult;
  lang: Lang;
}

export interface AskRequest {
  question: string;
  context: Jadual;
  history: ChatMessage[];
  lang: Lang;
}

export interface AskResponse {
  answer: string;
}

export interface ExportIcsRequest {
  jadual: Jadual;
  temujanji: Temujanji | null;
  tarikhMula: string; // ISO date the schedule starts
  lang: Lang;
}

// ---- Client-side storage (lib/storage.ts, localStorage key ubatku:records:v1) ----

export interface Rekod {
  id: string;
  nama: string; // e.g. "Mak Aisyah"
  lang: Lang;
  extraction: ExtractionResult; // user-confirmed version
  jadual: Jadual;
  /**
   * EXP-04: optional user-defined routine cues keyed by canonical slot name
   * ("Pagi" | "Tengah hari" | "Petang" | "Malam"). Display-only; never a
   * prescription instruction or timing override.
   */
  rutin?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

// ---- EXP-04 routine context ----

export interface RutinUpdateRequest {
  slot: string;
  cue: string | null;
}

export interface RutinUpdateResponse {
  slot: string;
  cue: string | null;
}

// ---- "Sudah Makan ✓" (check-off) — additive contract v2.2 ----

/** One check-off: a slot taken on a given day. */
export interface Pengambilan {
  id: string;
  slot: string; // "Pagi" | "Tengah hari" | "Petang" | "Malam"
  tarikh: string; // "YYYY-MM-DD" (patient's local day)
  diambilPada: string; // ISO timestamp
}

export interface PengambilanToggleRequest {
  slot: string;
  tarikh: string; // "YYYY-MM-DD"
}

export interface PengambilanToggleResponse {
  taken: boolean;
  pengambilan?: Pengambilan;
}

/** GET /api/rekod/[id]/pengambilan?dari=YYYY-MM-DD&hingga=YYYY-MM-DD */
export interface PengambilanListResponse {
  pengambilan: Pengambilan[];
  /** Current streak of fully-completed days ending today (or yesterday if today is partial). */
  streak: number;
}

// ---- "Baca Untuk Saya" (TTS) ----

export interface TtsRequest {
  teks: string;
  lang: Lang;
}
