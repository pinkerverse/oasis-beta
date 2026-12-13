import assert from "node:assert/strict";
import test from "node:test";

import { dailyFocusDates } from "./daily-focus-dates.ts";

test("Tomorrow unlocks at exactly 3 pm on the device’s local clock", () => {
  const before = dailyFocusDates(new Date(2026, 11, 13, 14, 59, 59, 999));
  assert.equal(before.tomorrowAvailable, false);
  assert.equal(before.nextChangeAt, new Date(2026, 11, 13, 15).getTime());

  const at = dailyFocusDates(new Date(2026, 11, 13, 15));
  assert.equal(at.tomorrowAvailable, true);
  assert.equal(at.today, "2026-12-13");
  assert.equal(at.tomorrow, "2026-12-14");
  assert.equal(at.nextChangeAt, new Date(2026, 11, 14).getTime());
});

test("midnight starts a new preview window across month and year boundaries", () => {
  const lastDay = dailyFocusDates(new Date(2026, 11, 31, 23, 59));
  assert.equal(lastDay.tomorrow, "2027-01-01");
  assert.equal(lastDay.tomorrowAvailable, true);

  const newDay = dailyFocusDates(new Date(2027, 0, 1));
  assert.equal(newDay.today, "2027-01-01");
  assert.equal(newDay.tomorrow, "2027-01-02");
  assert.equal(newDay.tomorrowAvailable, false);
});
