import assert from "node:assert/strict";
import test from "node:test";
import { teacherWritingGuidance } from "./report-preferences.ts";
import {
  agreedEnglishVariant, approvedWritingSignal, effectiveWritingProfile, manualWritingSignal,
  parseWritingPreferences, requestedWritingContext, schoolCountryEnglish, writingSignalCutoff, writingSuggestions,
} from "./writing-memory.ts";

test("school and mandatory template spelling take priority over the personal setting", () => {
  const preferences = { general: { spelling: "british", tone: "formal" }, reports: { tone: "warm" } } as const;
  assert.equal(effectiveWritingProfile(preferences, "reports", "american").spelling, "american");
  assert.equal(effectiveWritingProfile(preferences, "reports", "american", "british").spelling, "british");
  assert.equal(schoolCountryEnglish("United States of America"), "american");
  assert.equal(schoolCountryEnglish("U.K."), "british");
  assert.equal(schoolCountryEnglish("India"), undefined);
  assert.equal(agreedEnglishVariant(["american", "unspecified", "american"]), "american");
  assert.equal(agreedEnglishVariant(["american", "british"]), undefined);
});

test("audience styles override defaults only in their own workflows", () => {
  const preferences = parseWritingPreferences({
    general: { tone: "formal" },
    observations: { length: "concise", sample: "private text" },
    families: { tone: "warm", familyAddress: "direct" },
    unknown: { tone: "formal" },
  });
  assert.deepEqual(preferences.observations, { length: "concise" });
  assert.equal(effectiveWritingProfile(preferences, "observations").tone, "formal");
  assert.equal(effectiveWritingProfile(preferences, "families").tone, "warm");
  assert.equal(effectiveWritingProfile(preferences, "reports").familyAddress, undefined);
  assert.match(teacherWritingGuidance({ oasis_writing_profile: effectiveWritingProfile(preferences, "families") }), /Address the family directly/);
});

test("approved edits yield only allowlisted style signals", () => {
  assert.deepEqual(approvedWritingSignal("Please make this sound warmer."), { dimension: "tone", preference: "warm" });
  assert.deepEqual(approvedWritingSignal("Use British English"), { dimension: "spelling", preference: "british" });
  assert.equal(approvedWritingSignal("He now initiates conversations independently."), undefined);
  assert.equal(approvedWritingSignal("Make it warmer and mention the new school."), undefined);
  assert.equal(approvedWritingSignal("Make this particular report shorter"), undefined);
  assert.deepEqual(manualWritingSignal("AB had a great week. AB counted six shells.", "AB counted six shells."),
    { dimension: "opening", preference: "direct" });
  assert.equal(manualWritingSignal("AB had a great week. AB counted six shells.", "AB counted ten shells."), undefined);
});

test("learning needs independent report drafts and consistent agreement", () => {
  const signal = { dimension: "tone", preference: "warm" } as const;
  assert.deepEqual(writingSuggestions(["a", "a", "b"].map((root) => ({ ...signal, root }))), []);
  assert.deepEqual(writingSuggestions(["a", "b", "c"].map((root) => ({ ...signal, root }))), [signal]);
  assert.deepEqual(writingSuggestions([
    ...["a", "b", "c"].map((root) => ({ ...signal, root })),
    { dimension: "tone", preference: "formal", root: "d" },
  ]), []);
  assert.equal(writingSignalCutoff(Date.parse("2026-12-28T00:00:00Z")), "2026-07-01T00:00:00.000Z");
});


test("Ask OASIS loads the relevant style when the teacher requests writing", () => {
  assert.equal(requestedWritingContext("What has AB been working on?"), undefined);
  assert.equal(requestedWritingContext("Draft a note to parents about this evidence."), "families");
  assert.equal(requestedWritingContext("Rewrite this classroom observation."), "observations");
  assert.equal(requestedWritingContext("Help me draft a conference summary."), "reports");
  assert.equal(requestedWritingContext("Write a short teaching reflection."), "professional");
});
