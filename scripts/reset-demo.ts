// One-off: reset the seeded demo record (BE-01 wiped its slot medicines
// when an appointment was saved). Deletes the demo record's rows, then the
// demo record itself — `npx prisma db seed` recreates it idempotently.
// Real user records are untouched. Run with the dev server STOPPED.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const id = "demo-mak-aisyah";
  const existing = await prisma.rekod.findUnique({ where: { id } });
  if (!existing) {
    console.log("Demo record absent — nothing to reset.");
    return;
  }
  await prisma.temujanji.deleteMany({ where: { rekodId: id } });
  await prisma.slotMasa.deleteMany({ where: { rekodId: id } });
  await prisma.ubatItem.deleteMany({ where: { rekodId: id } });
  await prisma.rekod.delete({ where: { id } });
  console.log("Demo record deleted — run `npx prisma db seed` next.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
