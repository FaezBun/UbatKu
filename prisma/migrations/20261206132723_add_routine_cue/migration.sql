-- CreateTable
CREATE TABLE "RoutineCue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "rekodId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "cue" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RoutineCue_rekodId_fkey" FOREIGN KEY ("rekodId") REFERENCES "Rekod" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "RoutineCue_rekodId_slot_key" ON "RoutineCue"("rekodId", "slot");
