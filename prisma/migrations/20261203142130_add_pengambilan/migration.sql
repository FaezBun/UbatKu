-- CreateTable
CREATE TABLE "Pengambilan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "rekodId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "tarikh" TEXT NOT NULL,
    "diambilPada" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Pengambilan_rekodId_fkey" FOREIGN KEY ("rekodId") REFERENCES "Rekod" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Pengambilan_rekodId_slot_tarikh_key" ON "Pengambilan"("rekodId", "slot", "tarikh");
