import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAskCitations } from "./ask-oasis-citations.ts";

test("the visible inline sources determine which evidence cards appear", () => {
  assert.deepEqual(normalizeAskCitations("AB compared the sticks. [2] [99]", [1, 2], 2), {
    answer: "AB compared the sticks. [2]", sourceNumbers: [2],
  });
});

test("valid structured sources get a visible marker when the reply omits one", () => {
  assert.deepEqual(normalizeAskCitations("AB compared the sticks.", [0, 1, 1, 3], 2), {
    answer: "AB compared the sticks.\n\nSources [1]", sourceNumbers: [1],
  });
  assert.deepEqual(normalizeAskCitations("Try offering two objects to compare.", [], 2), {
    answer: "Try offering two objects to compare.", sourceNumbers: [],
  });
});
