// FE-03 self-check for lib/review.ts (pure functions, no app import needed).
// Run: npx tsx scripts/check-review.ts
import assert from "node:assert/strict";
import { itemKey, reviewStatus } from "../lib/review";
import type { ExtractionResult, UbatItem } from "../shared/types";

const med = (over: Partial<UbatItem>): UbatItem => ({
  id: "u1",
  namaLabel: "Amlodipine 5mg",
  warnaBentuk: null,
  dos: "1 biji",
  kekerapan: "sekali sehari",
  masaCadangan: ["pagi"],
  arahan: null,
  tempoh: null,
  confidence: "high",
  ...over,
});

const appt = {
  tarikh: "2026-12-15",
  masa: null,
  klinik: null,
  doktor: null,
  nota: null,
};

const base: ExtractionResult = {
  items: [med({})],
  temujanji: null,
  amaranKabur: [],
  perluSemak: false,
};

// Keying: content change → different key → acknowledgement no longer matches.
assert.equal(itemKey(med({})), itemKey(med({})));
assert.notEqual(itemKey(med({ dos: "2 biji" })), itemKey(med({})));

// Gate: nothing acknowledged → not ready.
assert.equal(reviewStatus(base, {}).ready, false);
const k1 = itemKey(med({}));

// Gate: acknowledged + complete → ready (medicines only, no appointment).
assert.equal(reviewStatus(base, { [k1]: true }).ready, true);

// Gate: edit after acknowledging (dose changed) → un-checked again.
assert.equal(
  reviewStatus({ ...base, items: [med({ dos: "2 biji" })] }, { [k1]: true })
    .ready,
  false,
);

// Gate: blank required field blocks submission even when acknowledged.
const blankDose = med({ dos: "  " });
assert.equal(
  reviewStatus({ ...base, items: [blankDose] }, { [itemKey(blankDose)]: true })
    .ready,
  false,
);

// Gate: appointment-only record with a valid date is ready.
assert.equal(
  reviewStatus({ ...base, items: [], temujanji: { ...appt } }, {}).ready,
  true,
);

// Gate: appointment present but date missing → must be corrected.
assert.equal(
  reviewStatus(
    { ...base, items: [med({})], temujanji: { ...appt, tarikh: "" } },
    { [k1]: true },
  ).ready,
  false,
);

// Gate: completely empty extraction never silently completes.
assert.equal(reviewStatus({ ...base, items: [] }, {}).ready, false);

// Counts feed the "X/Y ubat disemak" summary.
const two = { ...base, items: [med({}), med({ id: "u2" })] };
assert.equal(reviewStatus(two, { [k1]: true }).ackedCount, 1);
assert.equal(reviewStatus(two, { [k1]: true }).medsCount, 2);

console.log("check-review: all asserts passed");
