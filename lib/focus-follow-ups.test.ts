import assert from "node:assert/strict";
import test from "node:test";
import { followUpWindow, selectFocusFollowUps } from "./focus-follow-ups.ts";

const matching = (statementId = "measure", statementText = "Compare lengths") => [{
  statementMatches: [{ statementId, statementText }],
}];
const learners = [
  { id: "a", firstName: "Avery", lastName: "Brook" },
  { id: "d", firstName: "Drew", lastName: "Park" },
  { id: "b", firstName: "Blair", lastName: "West" },
];
function observation(id: string, learner: string, date: string, values: Record<string, unknown> = {}) {
  return {
    id, learner_ids: [learner], observation_date: date, framework_key: "framework",
    observation: "Avery Brook lined up three blocks and compared their lengths.",
    framework_matches: matching(),
    next_steps: [`Offer ${id} pieces and invite the learner to compare their lengths.`],
    ...values,
  } as Parameters<typeof selectFocusFollowUps>[0]["observations"][number];
}
const date = "2026-12-28";
const select = (records: ReturnType<typeof observation>[]) => selectFocusFollowUps({
  date, frameworkKey: "framework", focusObjective: "Compare lengths", learners,
  objectives: [{ id: "measure", text: "Compare lengths" }, { id: "turns", text: "Take turns" }],
  observations: records,
});

test("follow-ups prioritize the focus objective, bound the output and retain redacted provenance", () => {
  const results = select([
    observation("measured", "a", "2026-12-20"),
    observation("cooperation", "d", "2026-12-26", { framework_matches: matching("turns", "Take turns") }),
    observation("previous cooperative play", "b", "2026-12-21", { framework_matches: matching("turns", "Take turns") }),
  ]);
  assert.equal(results.length, 2);
  assert.equal(results[0].observationId, "measured");
  assert.equal(results[0].learnerInitials, "AB");
  assert.match(results[0].evidence, /^AB lined up three blocks/);
  assert.match(results[0].reason, /objective in this day’s focus/);
  assert.equal(results[1].observedOn, "2026-12-26");
});

test("later linked evidence retires stale suggestions even if it has no next step", () => {
  assert.deepEqual(select([
    observation("earlier", "a", "2026-12-16"),
    observation("later", "a", "2026-12-27", { next_steps: [] }),
  ]), []);
  assert.equal(select([observation("still current", "a", "2026-12-16"),
    observation("other objective", "a", "2026-12-27", { framework_matches: matching("turns", "Take turns"), next_steps: [] })]).length, 1);
});

test("expired, private, ambiguous, out-of-roster and stale framework records stay excluded", () => {
  assert.equal(followUpWindow(date), "2026-11-30");
  assert.deepEqual(select([
    observation("too old", "a", "2026-11-29"),
    observation("future", "d", "2026-12-29"),
    observation("same day", "a", date),
    observation("different framework", "a", "2026-12-21", { framework_key: "old" }),
    observation("incorrectly reused identifier", "a", "2026-12-22", { framework_matches: matching("measure", "Recognise colours") }),
    observation("ambiguous lesson", "a", "2026-12-23", { framework_matches: [...matching(), ...matching("turns", "Take turns")] }),
    observation("group", "a", "2026-12-26", { learner_ids: ["a", "d"] }),
    observation("out of roster", "unknown", "2026-12-26"),
    observation("private", "d", "2026-12-27", { next_steps: ["Contact family@example.com."] }),
  ]), []);
});

test("identical suggested wording does not fill the whole-class focus", () => {
  const next_steps = ["Compare the lengths again using two kinds of materials."];
  assert.equal(select([
    observation("first", "a", "2026-12-26", { next_steps }),
    observation("second", "d", "2026-12-27", { next_steps }),
  ]).length, 1);
});
