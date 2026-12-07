// UbatKu — dummy seed data for development and demos (PRD §7 FR-12, FR-20).
// Demo materials (video, submission proof) use this profile only — T&C 16.2.
//
// ── BACKEND OWNER NOTE — merged from tempfix (2026-12-07) ───────────────────
// This seed now also creates FOUR synthetic demo records for the judges'
// account (demo@ubatku.my) so the "Rekod tersimpan" list is believable:
//   demo-ayah-ibrahim  BM, full 4-slot day, 6 meds, 2 routine cues,
//                      future appointment, seeded check-ins (today + 3 days)
//   demo-nenek-salmah  BM, appointment-only record (no schedule)
//   demo-uncle-tan     EN content, past appointment ("Sudah lepas" state)
//   demo-kakak-farah   BM, all slots checked today (completed state)
//
// WHAT TO DO (once per database: local AND the live server): `npm run seed`
// A code merge does NOT populate any database. Either confirm the container
// entry runs the seed, or run it once against the live DB.
//
// RULES:
// - Idempotent PER RECORD: each record is skipped when its id already exists.
//   Never delete/recreate existing rows — re-running must not wipe real usage
//   data (T&C 9.1.4 Real User proof).
// - Keep UbatItem ids stable: SlotMasa.ubatIds is a JSON array of UbatItem.id
//   and teranganUbat is keyed by the same ids; mismatches drop medicines from
//   the schedule.
// - No schema/migration change needed for these records.
// - Rollback: delete the four demo-* Rekod rows (children cascade).
// ────────────────────────────────────────────────────────────────────────────
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_ID = "demo-mak-aisyah";
const DEMO_USER_ID = "demo-user-ubatku";
const DEMO_EMAIL = "demo@ubatku.my";
const DEMO_PASSWORD = "ubatku-demo"; // shown on the landing page for judges (FR-20)
const DISCLAIMER_BM =
  "UbatKu membantu membaca dan menyusun maklumat ubat anda. Ia bukan nasihat perubatan. Sahkan jadual dengan farmasi atau klinik anda.";
const DISCLAIMER_EN =
  "UbatKu helps you read and organise your medicine information. It is not medical advice. Confirm the schedule with your pharmacy or clinic.";

// Check-in dates are the patient's local day (MYT), matching the pengambilan
// API contract: "YYYY-MM-DD" in Asia/Kuala_Lumpur.
function tarikhMyt(offsetHari = 0): string {
  const masa = Date.now() - offsetHari * 86_400_000;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(masa));
}

function diambilPada(tarikh: string, jam: string): Date {
  // MYT is UTC+8 all year.
  return new Date(`${tarikh}T${jam}:00+08:00`);
}

async function main() {
  // Demo account for judges (idempotent).
  const demoUser = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      id: DEMO_USER_ID,
      email: DEMO_EMAIL,
      name: "Demo Hakim (UbatKu)",
      passwordHash: bcrypt.hashSync(DEMO_PASSWORD, 10),
    },
  });

  // Per-record idempotency: seed each demo record independently. Do NOT
  // reintroduce the old early-return (skip-all when demo-mak-aisyah exists) —
  // that is why existing databases never received new seed records.
  const seedIfAbsent = async (id: string, data: object) => {
    const existing = await prisma.rekod.findUnique({ where: { id } });
    if (existing) {
      console.log(`Record ${id} already present — skipping.`);
      return;
    }
    await prisma.rekod.create({ data: data as never });
    console.log(`Seeded record: ${id}`);
  };

  await seedIfAbsent(DEMO_ID, {
    id: DEMO_ID,
    userId: demoUser.id,
    nama: "Mak Aisyah (Demo)",
    lang: "bm",
    ringkasan:
      "Jadual ubat harian: Pagi selepas sarapan — Amlodipine 5mg (1 biji), Metformin 500mg (1 biji), Aspirin 100mg (1 biji). Malam — Metformin 500mg (1 biji selepas makan), Simvastatin 20mg (1 biji sebelum tidur). Temujanji: 15 Dis 2026, 9:30 pagi, Klinik Kesihatan Puchong (Dr. Siti).",
    disclaimer: DISCLAIMER_BM,
    ubat: {
      create: [
        {
          id: "demo-u1",
          namaLabel: "Amlodipine 5mg",
          warnaBentuk: "putih bulat",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["pagi"]',
          arahan: "lepas sarapan",
          tempoh: "30 hari",
          confidence: "high",
          fungsiMudah:
            "Ubat ini membantu menurunkan tekanan darah supaya jantung tidak bekerja kuat.",
          tips: "Makan pada masa yang sama setiap pagi. Jangan berhenti walaupun rasa sihat.",
          amaran:
            "Kalau rasa pening sangat atau pitam, jumpa doktor dengan segera.",
        },
        {
          id: "demo-u2",
          namaLabel: "Metformin 500mg",
          warnaBentuk: "putih bujur",
          dos: "1 biji",
          kekerapan: "dua kali sehari",
          masaCadangan: '["pagi","malam"]',
          arahan: "selepas makan",
          tempoh: "30 hari",
          confidence: "high",
          fungsiMudah:
            "Ubat ini menurunkan gula dalam darah untuk pesakit kencing manis.",
          tips: "Makan selepas makan supaya perut tidak pedih.",
          amaran:
            "Kalau rasa loya atau perut tidak selesa berterusan, beritahu doktor.",
        },
        {
          id: "demo-u3",
          namaLabel: "Simvastatin 20mg",
          warnaBentuk: "putih bujur",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["malam"]',
          arahan: "sebelum tidur",
          tempoh: "30 hari",
          confidence: "high",
          fungsiMudah: "Ubat ini menurunkan kolesterol dalam darah.",
          tips: "Ambil sebelum tidur kerana badan buat kolesterol pada waktu malam.",
          amaran: "Kalau rasa sakit otot yang luar biasa, jumpa doktor.",
        },
        {
          id: "demo-u4",
          namaLabel: "Aspirin 100mg",
          warnaBentuk: "putih bulat kecil",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["pagi"]',
          arahan: "selepas makan",
          tempoh: "30 hari",
          confidence: "low",
          fungsiMudah:
            "Ubat ini membantu darah tidak mudah berketul untuk elak serangan jantung.",
          tips: "Makan selepas makan untuk lindung perut.",
          amaran: "Beritahu doktor kalau mudah lebam atau ada pendarahan.",
        },
      ],
    },
    slot: {
      create: [
        {
          slot: "Pagi",
          waktuCadangan: "7:00–8:00 pagi, selepas sarapan",
          peringatan:
            "Ambil 3 biji ubat pagi selepas sarapan. Minum air secukupnya.",
          ubatIds: '["demo-u1","demo-u2","demo-u4"]',
          urutan: 0,
        },
        {
          slot: "Malam",
          waktuCadangan:
            "7:00–8:00 malam (Metformin selepas makan) & sebelum tidur (Simvastatin)",
          peringatan:
            "Metformin selepas makan malam. Simvastatin diambil sebelum tidur.",
          ubatIds: '["demo-u2","demo-u3"]',
          urutan: 1,
        },
      ],
    },
    temujanji: {
      create: {
        tarikh: "2026-12-15",
        masa: "09:30",
        klinik: "Klinik Kesihatan Puchong",
        doktor: "Dr. Siti",
        nota: "Bawa buku rekod ubat",
      },
    },
  });

  // Ayah Ibrahim (Demo) — BM; a full four-slot day with routine cues, a
  // future appointment and a three-day check-in streak (today partial).
  await seedIfAbsent("demo-ayah-ibrahim", {
    id: "demo-ayah-ibrahim",
    userId: demoUser.id,
    nama: "Ayah Ibrahim (Demo)",
    lang: "bm",
    ringkasan:
      "Jadual ubat harian: Pagi — Losartan 100mg, Gliclazide 80mg, Metformin 850mg. Tengah hari — Kalsium Karbonat 500mg. Petang — Vitamin D3. Malam — Metformin 850mg, Atorvastatin 20mg. Temujanji: 8 Jan 2027, Klinik Kesihatan Shah Alam (Dr. Ravi).",
    disclaimer: DISCLAIMER_BM,
    ubat: {
      create: [
        {
          id: "demo-ayah-u1",
          namaLabel: "Losartan 100mg",
          warnaBentuk: "putih bujur",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["pagi"]',
          arahan: "lepas sarapan",
          tempoh: "30 hari",
          confidence: "high",
          fungsiMudah: "Ubat ini melegakan tekanan darah tinggi.",
          tips: "Makan pada waktu yang sama setiap pagi.",
          amaran:
            "Kalau rasa pening berdiri dari duduk, bangun perlahan-lahan.",
        },
        {
          id: "demo-ayah-u2",
          namaLabel: "Gliclazide 80mg",
          warnaBentuk: "putih bulat",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["pagi"]',
          arahan: "selepas sarapan",
          tempoh: "30 hari",
          confidence: "low",
          fungsiMudah:
            "Ubat ini membantu pankreas keluarkan insulin untuk kawal gula darah.",
          tips: "Jangan langgar waktu makan supaya gula tidak jatuh rendah.",
          amaran:
            "Perlu disahkan dulu dengan farmasi — dos perlu semak dengan gula darah terkini.",
        },
        {
          id: "demo-ayah-u3",
          namaLabel: "Metformin 850mg",
          warnaBentuk: "putih bujur",
          dos: "1 biji",
          kekerapan: "dua kali sehari",
          masaCadangan: '["pagi","malam"]',
          arahan: "selepas makan",
          tempoh: "30 hari",
          confidence: "high",
          fungsiMudah: "Ubat ini menurunkan gula dalam darah.",
          tips: "Makan selepas makan supaya perut selesa.",
          amaran: "Kalau loya berterusan, beritahu doktor.",
        },
        {
          id: "demo-ayah-u4",
          namaLabel: "Kalsium Karbonat 500mg",
          warnaBentuk: "putih bulat besar",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["tengah hari"]',
          arahan: "selepas makan tengah hari",
          tempoh: "60 hari",
          confidence: "high",
          fungsiMudah: "Suplemen ini menguatkan tulang.",
          tips: "Minum air secukupnya selepas makan.",
          amaran: "Kalau perut tidak selesa, cuba bahagikan waktu makan.",
        },
        {
          id: "demo-ayah-u5",
          namaLabel: "Vitamin D3 1000 IU",
          warnaBentuk: "kapsul kuning kecil",
          dos: "1 kapsul",
          kekerapan: "sekali sehari",
          masaCadangan: '["petang"]',
          arahan: "selepas makan petang",
          tempoh: "60 hari",
          confidence: "high",
          fungsiMudah: "Suplemen ini membantu badan serap kalsium.",
          tips: "Ambil bersama makan yang ada lemak untuk serapan lebih baik.",
          amaran: "",
        },
        {
          id: "demo-ayah-u6",
          namaLabel: "Atorvastatin 20mg",
          warnaBentuk: "putih bulat",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["malam"]',
          arahan: "sebelum tidur",
          tempoh: "30 hari",
          confidence: "high",
          fungsiMudah: "Ubat ini menurunkan kolesterol dalam darah.",
          tips: "Ambil sebelum tidur setiap malam.",
          amaran: "Kalau rasa sakit otot luar biasa, jumpa doktor.",
        },
      ],
    },
    slot: {
      create: [
        {
          slot: "Pagi",
          waktuCadangan: "7:00–8:00 pagi, selepas sarapan",
          peringatan:
            "Tiga ubat pagi selepas sarapan. Jangan lewat lebih setengah jam.",
          ubatIds: '["demo-ayah-u1","demo-ayah-u2","demo-ayah-u3"]',
          urutan: 0,
        },
        {
          slot: "Tengah hari",
          waktuCadangan: "12:30–1:30 tengah hari, selepas makan",
          peringatan: "Kalsium selepas makan tengah hari.",
          ubatIds: '["demo-ayah-u4"]',
          urutan: 1,
        },
        {
          slot: "Petang",
          waktuCadangan: "4:00–5:00 petang, selepas minum petang",
          peringatan: "Vitamin D selepas minum petang.",
          ubatIds: '["demo-ayah-u5"]',
          urutan: 2,
        },
        {
          slot: "Malam",
          waktuCadangan: "8:00–9:00 malam, selepas makan malam",
          peringatan:
            "Metformin selepas makan malam. Atorvastatin sebelum tidur.",
          ubatIds: '["demo-ayah-u3","demo-ayah-u6"]',
          urutan: 3,
        },
      ],
    },
    rutin: {
      create: [
        { slot: "Pagi", cue: "Selepas sarapan, ayah bawa jalan pagi 15 minit" },
        {
          slot: "Malam",
          cue: "Kotak ubat diletak atas meja makan sebelum tidur",
        },
      ],
    },
    temujanji: {
      create: {
        tarikh: "2027-01-08",
        masa: "10:00",
        klinik: "Klinik Kesihatan Shah Alam",
        doktor: "Dr. Ravi",
        nota: "Semak tekanan darah dan gula",
      },
    },
    pengambilan: {
      create: [
        // Tiga hari lalu — semua slot (untuk paparan rentetan/streak).
        ...[1, 2, 3].flatMap((hari) =>
          (
            [
              ["Pagi", "08:10"],
              ["Tengah hari", "12:50"],
              ["Petang", "16:35"],
              ["Malam", "21:05"],
            ] as const
          ).map(([slot, jam]) => ({
            slot,
            tarikh: tarikhMyt(hari),
            diambilPada: diambilPada(tarikhMyt(hari), jam),
          })),
        ),
        // Hari ini — separuh sahaja (Pagi + Tengah hari).
        {
          slot: "Pagi",
          tarikh: tarikhMyt(0),
          diambilPada: diambilPada(tarikhMyt(0), "08:05"),
        },
        {
          slot: "Tengah hari",
          tarikh: tarikhMyt(0),
          diambilPada: diambilPada(tarikhMyt(0), "12:45"),
        },
      ],
    },
  });

  // Nenek Salmah (Demo) — BM; appointment-only record (tiada jadual ubat).
  await seedIfAbsent("demo-nenek-salmah", {
    id: "demo-nenek-salmah",
    userId: demoUser.id,
    nama: "Nenek Salmah (Demo)",
    lang: "bm",
    ringkasan:
      "Rekod temujanji sahaja — tiada ubat harian buat masa ini. Temujanji: 20 Dis 2026, 9:00 pagi, Klinik Kesihatan Masjid Tanah (Dr. Farid).",
    disclaimer: DISCLAIMER_BM,
    ubat: { create: [] },
    slot: { create: [] },
    temujanji: {
      create: {
        tarikh: "2026-12-20",
        masa: "09:00",
        klinik: "Klinik Kesihatan Masjid Tanah",
        doktor: "Dr. Farid",
        nota: "Bawa beg ubat untuk semak semula",
      },
    },
  });

  // Uncle Tan (Demo) — EN content; past appointment ("Sudah lepas" state).
  await seedIfAbsent("demo-uncle-tan", {
    id: "demo-uncle-tan",
    userId: demoUser.id,
    nama: "Uncle Tan (Demo)",
    lang: "en",
    ringkasan:
      "Daily medicine schedule: Morning — Omeprazole 20mg, Metformin 500mg. Night — Atorvastatin 20mg, Metformin 500mg. Past appointment: 20 Nov 2026, Klinik Kesihatan Klang (Dr. Lim).",
    disclaimer: DISCLAIMER_EN,
    ubat: {
      create: [
        {
          id: "demo-tan-u1",
          namaLabel: "Metformin 500mg",
          warnaBentuk: "white oblong tablet",
          dos: "1 tablet",
          kekerapan: "twice daily",
          masaCadangan: '["pagi","malam"]',
          arahan: "after food",
          tempoh: "30 days",
          confidence: "high",
          fungsiMudah:
            "This medicine lowers blood sugar for diabetes patients.",
          tips: "Take it after meals so the stomach stays comfortable.",
          amaran: "Tell the doctor if nausea continues.",
        },
        {
          id: "demo-tan-u2",
          namaLabel: "Atorvastatin 20mg",
          warnaBentuk: "white round tablet",
          dos: "1 tablet",
          kekerapan: "once daily",
          masaCadangan: '["malam"]',
          arahan: "before bed",
          tempoh: "30 days",
          confidence: "high",
          fungsiMudah: "This medicine lowers cholesterol in the blood.",
          tips: "Take it at bedtime every night.",
          amaran: "See a doctor if unusual muscle pain occurs.",
        },
        {
          id: "demo-tan-u3",
          namaLabel: "Omeprazole 20mg",
          warnaBentuk: "pink oblong capsule",
          dos: "1 capsule",
          kekerapan: "once daily",
          masaCadangan: '["pagi"]',
          arahan: "before breakfast",
          tempoh: "14 days",
          confidence: "high",
          fungsiMudah: "This medicine reduces stomach acid.",
          tips: "Take it 30 minutes before breakfast.",
          amaran: "Tell the doctor if stomach pain continues.",
        },
      ],
    },
    slot: {
      create: [
        {
          slot: "Pagi",
          waktuCadangan: "7:30–8:00 pagi, sebelum sarapan",
          peringatan: "Omeprazole before breakfast. Metformin after breakfast.",
          ubatIds: '["demo-tan-u3","demo-tan-u1"]',
          urutan: 0,
        },
        {
          slot: "Malam",
          waktuCadangan: "9:00–10:00 malam, selepas makan malam",
          peringatan: "Metformin after dinner. Atorvastatin before bed.",
          ubatIds: '["demo-tan-u1","demo-tan-u2"]',
          urutan: 1,
        },
      ],
    },
    temujanji: {
      create: {
        tarikh: "2026-11-20",
        masa: "14:30",
        klinik: "Klinik Kesihatan Klang",
        doktor: "Dr. Lim",
        nota: "Follow-up blood test results",
      },
    },
  });

  // Kakak Farah (Demo) — BM; semua slot hari ini sudah ditanda.
  await seedIfAbsent("demo-kakak-farah", {
    id: "demo-kakak-farah",
    userId: demoUser.id,
    nama: "Kakak Farah (Demo)",
    lang: "bm",
    ringkasan:
      "Jadual suplemen harian: Pagi — Asid Folik 5mg. Malam — Multivitamin ibu mengandung. Semua waktu hari ini sudah ditanda.",
    disclaimer: DISCLAIMER_BM,
    ubat: {
      create: [
        {
          id: "demo-farah-u1",
          namaLabel: "Asid Folik 5mg",
          warnaBentuk: "putih bulat kecil",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["pagi"]',
          arahan: "lepas sarapan",
          tempoh: "90 hari",
          confidence: "high",
          fungsiMudah:
            "Suplemen ini penting untuk kesihatan ibu mengandung dan bayi.",
          tips: "Makan setiap pagi supaya jadi rutin.",
          amaran: "",
        },
        {
          id: "demo-farah-u2",
          namaLabel: "Multivitamin Ibu Mengandung",
          warnaBentuk: "tablet merah jambu",
          dos: "1 biji",
          kekerapan: "sekali sehari",
          masaCadangan: '["malam"]',
          arahan: "selepas makan malam",
          tempoh: "90 hari",
          confidence: "high",
          fungsiMudah: "Suplemen ini melengkapi zat untuk ibu mengandung.",
          tips: "Makan selepas makan malam supaya perut selesa.",
          amaran: "",
        },
      ],
    },
    slot: {
      create: [
        {
          slot: "Pagi",
          waktuCadangan: "8:00–9:00 pagi, selepas sarapan",
          peringatan: "Asid folik selepas sarapan.",
          ubatIds: '["demo-farah-u1"]',
          urutan: 0,
        },
        {
          slot: "Malam",
          waktuCadangan: "9:00–10:00 malam, selepas makan malam",
          peringatan: "Multivitamin selepas makan malam.",
          ubatIds: '["demo-farah-u2"]',
          urutan: 1,
        },
      ],
    },
    pengambilan: {
      create: [
        {
          slot: "Pagi",
          tarikh: tarikhMyt(0),
          diambilPada: diambilPada(tarikhMyt(0), "08:15"),
        },
        {
          slot: "Malam",
          tarikh: tarikhMyt(0),
          diambilPada: diambilPada(tarikhMyt(0), "21:20"),
        },
      ],
    },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
