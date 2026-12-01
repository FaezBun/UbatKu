-- CreateTable
CREATE TABLE "Rekod" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nama" TEXT NOT NULL,
    "lang" TEXT NOT NULL DEFAULT 'bm',
    "ringkasan" TEXT NOT NULL DEFAULT '',
    "disclaimer" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "UbatItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "rekodId" TEXT NOT NULL,
    "namaLabel" TEXT NOT NULL,
    "warnaBentuk" TEXT,
    "dos" TEXT NOT NULL,
    "kekerapan" TEXT NOT NULL,
    "masaCadangan" TEXT NOT NULL DEFAULT '[]',
    "arahan" TEXT,
    "tempoh" TEXT,
    "confidence" TEXT NOT NULL DEFAULT 'high',
    "fungsiMudah" TEXT NOT NULL DEFAULT '',
    "tips" TEXT NOT NULL DEFAULT '',
    "amaran" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "UbatItem_rekodId_fkey" FOREIGN KEY ("rekodId") REFERENCES "Rekod" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SlotMasa" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "rekodId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "waktuCadangan" TEXT NOT NULL,
    "peringatan" TEXT NOT NULL,
    "ubatIds" TEXT NOT NULL DEFAULT '[]',
    "urutan" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SlotMasa_rekodId_fkey" FOREIGN KEY ("rekodId") REFERENCES "Rekod" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Temujanji" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "rekodId" TEXT NOT NULL,
    "tarikh" TEXT NOT NULL,
    "masa" TEXT,
    "klinik" TEXT,
    "doktor" TEXT,
    "nota" TEXT,
    CONSTRAINT "Temujanji_rekodId_fkey" FOREIGN KEY ("rekodId") REFERENCES "Rekod" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Temujanji_rekodId_key" ON "Temujanji"("rekodId");
