import assert from "node:assert/strict";
import test from "node:test";
import { requestedCoveragePeriod, schoolTermCoverage } from "./ask-oasis-coverage-period.ts";

const terms = [
  { name: "Autumn", start_date: "2026-09-02", end_date: "2026-12-18" },
  { name: "Spring", start_date: "2027-01-05", end_date: "2027-03-31" },
];

test("coverage recognises a whole term, the previous term and a switch back to recent evidence", () => {
  assert.equal(requestedCoveragePeriod("Look across the whole term and tell me where my evidence is thinnest."), "term");
  assert.equal(requestedCoveragePeriod("Go beyond the last four weeks and use the whole term."), "term");
  assert.equal(requestedCoveragePeriod("What was my coverage last term?"), "previous-term");
  assert.equal(requestedCoveragePeriod("Use the last four weeks instead."), "recent");
  assert.equal(requestedCoveragePeriod("What should I look for in maths?"), undefined);
});

test("term coverage uses school dates through today and the last completed term during a break", () => {
  assert.deepEqual(schoolTermCoverage(terms, "2027-02-09", "term"), { label: "Spring", from: "2027-01-05", through: "2027-02-09" });
  const autumn = { label: "Autumn", from: "2026-09-02", through: "2026-12-18" };
  assert.deepEqual(schoolTermCoverage(terms, "2027-02-09", "previous-term"), autumn);
  assert.deepEqual(schoolTermCoverage(terms, "2027-01-02", "term"), autumn);
  assert.equal(schoolTermCoverage([], "2027-01-02", "term"), null);
  assert.equal(schoolTermCoverage(terms, "2026-08-31", "term"), null);
});
