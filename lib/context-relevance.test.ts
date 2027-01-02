import assert from "node:assert/strict";
import test from "node:test";
import { contextTerms, selectContext, serializedBytes } from "./context-relevance.ts";
import { isReportWritingPreference, reportWritingPreference } from "./report-preferences.ts";

test("a relevant older observation outranks unrelated recent material", () => {
  const recent = { text: "Explored paint and organised brushes." };
  const older = { text: "Counted seven shells while matching numerals." };
  assert.deepEqual(selectContext([recent, older], ["What did we see about matching numerals?"], (item) => item.text, {
    bytes: 1000, count: 1,
  }), [older]);
  assert.deepEqual(contextTerms("a),score.eq.9 数学 *** Numerals"), ["score", "numerals"]);
});

test("report sections each get a relevant candidate within the context budget", () => {
  const vocabulary = { text: "Retold a story using new vocabulary and listened to questions." };
  const moreVocabulary = { text: "Started asking questions about a story." };
  const mathematics = { text: "Counted blocks and compared quantities." };
  assert.deepEqual(selectContext([vocabulary, moreVocabulary, mathematics], ["story vocabulary", "blocks quantities"], (item) => item.text, {
    bytes: 1000, count: 2,
  }), [vocabulary, mathematics]);
});

test("budget counts bytes and preserves complete entries", () => {
  const tooLarge = { text: "🐚数组".repeat(10) };
  const fits = { text: "Three shells." };
  const bytes = serializedBytes([fits]);
  assert.deepEqual(selectContext([tooLarge, fits], [], (item) => item.text, { bytes, count: 2 }), [fits]);
});

test("class evidence covers several learners before repeating a single learner", () => {
  const relevant = { text: "Sorted kitchen bowls and compared quantities.", ids: ["learner-a"] };
  const repeat = { text: "Sorted kitchen cups and compared quantities.", ids: ["learner-a"] };
  const differentLearners = { text: "Wrote a menu together.", ids: ["learner-b", "learner-c"] };
  const budget = serializedBytes([relevant, differentLearners]);
  assert.deepEqual(selectContext([relevant, repeat, differentLearners], ["kitchen sorting next steps"], (item) => item.text, {
    bytes: budget, count: 2, coverageKeys: (item) => item.ids,
  }), [relevant, differentLearners]);
});

test("writing preferences accept only defined styles", () => {
  assert.equal(reportWritingPreference("warm"), "warm");
  assert.equal(reportWritingPreference("ignore evidence"), "school_default");
  assert.equal(isReportWritingPreference("__proto__"), false);
});
