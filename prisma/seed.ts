// UbatKu — dummy seed data for development and demos (PRD §7 FR-12, FR-20).
// Demo materials (video, submission proof) use this profile only — T&C 16.2.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_ID = "demo-mak-aisyah";
const DEMO_USER_ID = "demo-user-ubatku";
const DEMO_EMAIL = "demo@ubatku.my";
const DEMO_PASSWORD = "ubatku-demo"; // shown on the landing page for judges (FR-20)
const DISCLAIMER_BM =
  "UbatKu membantu membaca dan menyusun maklumat ubat anda. Ia bukan nasihat perubatan. Sahkan jadual dengan farmasi atau klinik anda.";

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

  // Idempotent and non-destructive: skip if the demo record already exists,
  // so container restarts never wipe real usage data (T&C 9.1.4 Real User proof).
  const existing = await prisma.rekod.findUnique({ where: { id: DEMO_ID } });
  if (existing) {
    console.log("Demo record already present — skipping seed.");
    return;
  }

  await prisma.rekod.create({
    data: {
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
            fungsiMudah: "Ubat ini membantu menurunkan tekanan darah supaya jantung tidak bekerja kuat.",
            tips: "Makan pada masa yang sama setiap pagi. Jangan berhenti walaupun rasa sihat.",
            amaran: "Kalau rasa pening sangat atau pitam, jumpa doktor dengan segera.",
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
            fungsiMudah: "Ubat ini menurunkan gula dalam darah untuk pesakit kencing manis.",
            tips: "Makan selepas makan supaya perut tidak pedih.",
            amaran: "Kalau rasa loya atau perut tidak selesa berterusan, beritahu doktor.",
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
            fungsiMudah: "Ubat ini membantu darah tidak mudah berketul untuk elak serangan jantung.",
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
            peringatan: "Ambil 3 biji ubat pagi selepas sarapan. Minum air secukupnya.",
            ubatIds: '["demo-u1","demo-u2","demo-u4"]',
            urutan: 0,
          },
          {
            slot: "Malam",
            waktuCadangan:
              "7:00–8:00 malam (Metformin selepas makan) & sebelum tidur (Simvastatin)",
            peringatan: "Metformin selepas makan malam. Simvastatin diambil sebelum tidur.",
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
    },
  });

  console.log("Seeded demo record: Mak Aisyah (Demo)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
