// UbatKu — DB ↔ wire mapping (design.md §5.2, §6). Routes stay thin: they call these
// helpers so Prisma details never leak into the API contract.
import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import type { ExtractionResult, Jadual, Rekod, UbatItem } from "@/shared/types";
import { db } from "./db";
import { DISCLAIMER } from "./ilmu";
import { extractionSchema, jadualSchema } from "./schemas";

type RekodWithRelations = Prisma.RekodGetPayload<{
  include: { ubat: true; slot: true; temujanji: true; rutin: true };
}>;

type ExtractionIn = z.infer<typeof extractionSchema>;
type JadualIn = z.infer<typeof jadualSchema>;

const include = {
  ubat: true,
  slot: true,
  temujanji: true,
  rutin: true,
} as const;

function safeJsonArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((v) => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

export function toWireRekod(rek: RekodWithRelations): Rekod {
  const items: UbatItem[] = rek.ubat.map((u) => ({
    id: u.id,
    namaLabel: u.namaLabel,
    warnaBentuk: u.warnaBentuk,
    dos: u.dos,
    kekerapan: u.kekerapan,
    masaCadangan: safeJsonArray(u.masaCadangan),
    arahan: u.arahan,
    tempoh: u.tempoh,
    confidence: u.confidence === "low" ? "low" : "high",
  }));

  const byId = new Map(items.map((i) => [i.id, i]));
  const jadual: Jadual = {
    jadualHarian: rek.slot.map((s) => ({
      slot: s.slot,
      waktuCadangan: s.waktuCadangan,
      ubat: safeJsonArray(s.ubatIds)
        .map((id) => byId.get(id))
        .filter((u): u is UbatItem => Boolean(u))
        .map((u) => ({
          id: u.id,
          namaLabel: u.namaLabel,
          warnaBentuk: u.warnaBentuk,
          dos: u.dos,
        })),
      peringatan: s.peringatan,
    })),
    teranganUbat: Object.fromEntries(
      rek.ubat.map((u) => [
        u.id,
        { fungsiMudah: u.fungsiMudah, tips: u.tips, amaran: u.amaran },
      ]),
    ),
    ringkasan: rek.ringkasan,
    disclaimer: rek.disclaimer || DISCLAIMER[rek.lang === "en" ? "en" : "bm"],
  };

  // EXP-04: only expose cues for slots this record's jadual still has; a cue
  // left behind after a schedule regeneration must not surface.
  const slotNames = new Set(rek.slot.map((s) => s.slot));
  const rutin: Record<string, string> = Object.fromEntries(
    rek.rutin.filter((r) => slotNames.has(r.slot)).map((r) => [r.slot, r.cue]),
  );

  return {
    id: rek.id,
    nama: rek.nama,
    lang: rek.lang === "en" ? "en" : "bm",
    extraction: {
      items,
      temujanji: rek.temujanji
        ? {
            tarikh: rek.temujanji.tarikh,
            masa: rek.temujanji.masa,
            klinik: rek.temujanji.klinik,
            doktor: rek.temujanji.doktor,
            nota: rek.temujanji.nota,
          }
        : null,
      amaranKabur: [],
      perluSemak: items.some((i) => i.confidence === "low"),
    },
    jadual,
    rutin,
    createdAt: rek.createdAt.toISOString(),
    updatedAt: rek.updatedAt.toISOString(),
  };
}

export async function listRekods(userId: string, namaFilter?: string | null) {
  const rows = await db.rekod.findMany({
    where: {
      userId,
      ...(namaFilter ? { nama: { contains: namaFilter } } : {}),
    },
    include,
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((r) => toWireRekod(r));
}

export async function getRekod(id: string, userId: string) {
  const row = await db.rekod.findFirst({
    where: { id, userId },
    include,
  });
  return row ? toWireRekod(row) : null;
}

/** Replace a record's children from the confirmed extraction + generated jadual. */
export async function saveRekodContent(
  id: string,
  userId: string,
  data: {
    nama?: string;
    lang?: "bm" | "en";
    extraction?: ExtractionIn;
    jadual?: JadualIn;
  },
) {
  const existing = await db.rekod.findFirst({ where: { id, userId } });
  if (!existing) return null;

  await db.$transaction([
    db.ubatItem.deleteMany({ where: { rekodId: id } }),
    db.slotMasa.deleteMany({ where: { rekodId: id } }),
    db.temujanji.deleteMany({ where: { rekodId: id } }),
    db.rekod.update({
      where: { id },
      data: {
        nama: data.nama ?? existing.nama,
        lang: data.lang ?? existing.lang,
        ringkasan: data.jadual?.ringkasan ?? existing.ringkasan,
        disclaimer: data.jadual?.disclaimer ?? existing.disclaimer,
      },
    }),
  ]);

  if (data.extraction) {
    await db.ubatItem.createMany({
      data: data.extraction.items.map((u) => ({
        // Preserve the extraction id: SlotMasa.ubatIds references these ids,
        // and silently re-keying rows here breaks every slot ↔ medicine link
        // (the "0 jenis ubat" schedule bug).
        ...(u.id ? { id: u.id } : {}),
        rekodId: id,
        namaLabel: u.namaLabel,
        warnaBentuk: u.warnaBentuk ?? null,
        dos: u.dos,
        kekerapan: u.kekerapan,
        masaCadangan: JSON.stringify(u.masaCadangan ?? []),
        arahan: u.arahan ?? null,
        tempoh: u.tempoh ?? null,
        confidence: u.confidence === "low" ? "low" : "high",
        fungsiMudah: data.jadual?.teranganUbat?.[u.id ?? ""]?.fungsiMudah ?? "",
        tips: data.jadual?.teranganUbat?.[u.id ?? ""]?.tips ?? "",
        amaran: data.jadual?.teranganUbat?.[u.id ?? ""]?.amaran ?? "",
      })),
    });
    if (data.extraction.temujanji?.tarikh) {
      await db.temujanji.create({
        data: {
          rekodId: id,
          tarikh: data.extraction.temujanji.tarikh,
          masa: data.extraction.temujanji.masa ?? null,
          klinik: data.extraction.temujanji.klinik ?? null,
          doktor: data.extraction.temujanji.doktor ?? null,
          nota: data.extraction.temujanji.nota ?? null,
        },
      });
    }
  }

  if (data.jadual?.jadualHarian?.length) {
    await db.slotMasa.createMany({
      data: data.jadual.jadualHarian.map((s, index) => ({
        rekodId: id,
        slot: s.slot,
        waktuCadangan: s.waktuCadangan,
        peringatan: s.peringatan,
        ubatIds: JSON.stringify(
          s.ubat.map((u) => u.id).filter((id): id is string => Boolean(id)),
        ),
        urutan: index,
      })),
    });
  }

  return getRekod(id, userId);
}

// Re-exported for convenience so routes can import wire types alongside helpers.
export type { ExtractionIn, JadualIn };
