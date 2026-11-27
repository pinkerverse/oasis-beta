import assert from "node:assert/strict";
import test from "node:test";
import { parseLeuvenInput } from "./leuven.ts";

const now = Date.parse("2026-11-27T12:00:00Z");
const input = { learner_id: "00000000-0000-0000-0000-000000000001", observed_at: "2026-11-27T10:00:00Z", duration_minutes: 2, wellbeing: 4, involvement: 5, context: "Building outdoors", note: "Returned to the tower after a brief interruption.", next_step: "Offer more blocks." };

test("Leuven records preserve both teacher scores independently and exclude attainment fields", () => {
  const result = parseLeuvenInput({ ...input, assessmentStatus: "Meeting", developmentalLevel: 5, school_id: "another-school" }, now);
  assert.equal(result.wellbeing, 4);
  assert.equal(result.involvement, 5);
  assert.equal(result.observed_at, "2026-11-27T10:00:00.000Z");
  assert.equal("assessmentStatus" in result, false);
  assert.equal("school_id" in result, false);
});

test("Unobserved scales remain missing, never zero or a default rating", () => {
  assert.equal(parseLeuvenInput({ ...input, wellbeing: null }, now).wellbeing, null);
  assert.equal(parseLeuvenInput({ ...input, involvement: "" }, now).involvement, null);
  assert.throws(() => parseLeuvenInput({ ...input, wellbeing: null, involvement: null }, now), /at least one/);
});

test("Ratings reject out-of-range, fractional and coerced values", () => {
  for (const value of [0, 6, 2.5, "4", true, NaN, Infinity]) {
    for (const field of ["wellbeing", "involvement"]) assert.throws(() => parseLeuvenInput({ ...input, [field]: value }, now), /whole numbers/);
  }
});

test("Leuven observations require context, evidence, learner, date and duration", () => {
  for (const patch of [{ context: " " }, { note: "" }, { note: "x".repeat(2001) }, { next_step: "x".repeat(1001) }, { learner_id: "other" }, { duration_minutes: 0 }, { duration_minutes: 121 }, { observed_at: "not a date" }, { observed_at: "2026-12-01T12:00:00Z" }]) {
    assert.throws(() => parseLeuvenInput({ ...input, ...patch }, now));
  }
  assert.equal(parseLeuvenInput({ ...input, next_step: "" }, now).next_step, "");
  assert.throws(() => parseLeuvenInput({ ...input, observed_at: "2026-02-30T10:00:00Z" }, now));
});
