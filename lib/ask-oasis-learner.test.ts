import assert from "node:assert/strict";
import test from "node:test";
import { resolveAssistantLearner } from "./ask-oasis-learner.ts";

const roster = [{ id: "learner-a", initials: "AB" }, { id: "learner-d", initials: "DB" }];

test("a named learner takes priority over the class view or a different selection", () => {
  assert.deepEqual(resolveAssistantLearner("tell me about AB", roster, null, null), { kind: "learner", id: "learner-a" });
  assert.deepEqual(resolveAssistantLearner("how is ab doing?", roster, "learner-d", "learner-d"), { kind: "learner", id: "learner-a" });
});

test("unknown initials never fall back to another learner", () => {
  for (const question of ["tell me about AB", "tell me about ab", "tell me about ab please", "AB?"]) {
    assert.deepEqual(resolveAssistantLearner(question, roster.slice(1), "learner-d", "learner-d"),
      { kind: "unknown", initials: "AB" });
  }
});

test("duplicate initials need a precise roster selection", () => {
  const duplicates = [...roster, { id: "learner-other", initials: "AB" }];
  assert.deepEqual(resolveAssistantLearner("Tell me about AB", duplicates, null, null), { kind: "ambiguous", initials: "AB" });
  assert.deepEqual(resolveAssistantLearner("Tell me about AB", duplicates, "learner-other", null),
    { kind: "learner", id: "learner-other" });
  assert.deepEqual(resolveAssistantLearner("Tell me about AB and DB", roster, null, null), { kind: "multiple" });
  assert.deepEqual(resolveAssistantLearner("tell me about ab and db", roster, null, null), { kind: "multiple" });
});

test("follow-ups stay on the same learner until the teacher changes scope", () => {
  assert.deepEqual(resolveAssistantLearner("How can I help her next?", roster, "learner-d", "learner-a"),
    { kind: "learner", id: "learner-a" });
  assert.deepEqual(resolveAssistantLearner("What about the whole class?", roster, "learner-d", "learner-a"), { kind: "class" });
  assert.deepEqual(resolveAssistantLearner("How can I help her next?", roster, null, "not-in-class"), { kind: "class" });
});

test("ordinary words stay class-wide even if they match roster initials", () => {
  const ambiguousWords = [...roster, { id: "learner-an", initials: "AN" }];
  assert.deepEqual(resolveAssistantLearner("Can you give me an activity?", ambiguousWords, null, null), { kind: "class" });
  assert.deepEqual(resolveAssistantLearner("Tell me about AN.", ambiguousWords, null, null), { kind: "learner", id: "learner-an" });
});
