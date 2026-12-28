import assert from "node:assert/strict";
import test from "node:test";
import { mentionedObservationDate, selectContext } from "./context-relevance.ts";
import { editableSections, reportTextChange, reviseReport, type EditableReport } from "./report-revisions.ts";
import { recurringSpelling, spellingRevision, teacherWritingGuidance } from "./report-preferences.ts";

const section = (key: string, text: string) => ({
  key, heading: key, text, format: "narrative" as const, bullets: [], evidenceEntryIds: [],
});

const draft: EditableReport = {
  learnerId: "learner", learnerInitials: "AB", templateId: "template", templateName: "Midyear",
  reportKind: "midyear", wordCount: 0, wordLimit: 100,
  sections: [
    section("thinking", "First sentence. Second sentence.  Final sentence."),
    section("movement", "Teacher’s own wording.\nWith a line break."),
    section("nextSteps", "Finalized wording."),
  ],
  lockedSectionKeys: ["nextSteps"], manuallyEditedSectionKeys: ["movement"],
};

test("selected text retains exact surrounding whitespace and other sections", () => {
  const updated = reviseReport(draft, { key: "thinking", range: { start: 16, end: 32 } }, [
    section("thinking", "Replacement sentence."),
  ]);
  assert.equal(updated?.sections[0].text, "First sentence. Replacement sentence.  Final sentence.");
  assert.equal(updated?.sections[1], draft.sections[1]);
  assert.equal(updated?.sections[2], draft.sections[2]);
});

test("full-report edits exclude finalized and manually edited sections", () => {
  assert.deepEqual(editableSections(draft, null).map(({ key }) => key), ["thinking"]);
  assert.equal(reviseReport(draft, null, [section("movement", "Overwrite")]), null);
  assert.equal(reviseReport(draft, { key: "nextSteps" }, [section("nextSteps", "Overwrite")]), null);
  assert.ok(reviseReport(draft, { key: "movement" }, [section("movement", "Explicit edit")]));
});

test("preview isolates added and deleted spans", () => {
  assert.deepEqual(reportTextChange("A cool day", "A warm day"), {
    prefix: "A ", removed: "cool", added: "warm", suffix: " day",
  });
});

test("style learning recognizes recurring spelling changes and ignores factual corrections", () => {
  assert.equal(spellingRevision("AB chose a favorite color.", "AB chose a favourite colour."), "british");
  assert.equal(spellingRevision("AB chose a favorite color.", "AB named a favourite colour."), undefined);
  assert.equal(recurringSpelling(["one", "one", "two"].map((root) => ({ root, spelling: "british" }))), undefined);
  assert.equal(recurringSpelling(["one", "two", "three"].map((root) => ({ root, spelling: "british" }))), "british");
  assert.equal(recurringSpelling([
    { root: "one", spelling: "american" },
    ...["one", "two", "three"].map((root) => ({ root, spelling: "british" })),
  ]), undefined);
  assert.match(teacherWritingGuidance({ oasis_writing_profile: { spelling: "british", custom: "private content" } }), /^Use British English spelling\.$/);
});


test("a request for last Tuesday reserves room for that day’s evidence", () => {
  const date = mentionedObservationDate("Include the observation from last Tuesday.", "2026-12-28");
  assert.equal(date, "2026-12-22");
  assert.equal(mentionedObservationDate("last Tuesday", "2026-12-22"), "2026-12-15");
  const evidence = [{ date: "2026-12-24", text: "Repeated mathematical vocabulary." }, { date, text: "AB counted three blocks." }];
  const selected = selectContext(evidence, ["mathematical vocabulary"], (item) => item.text, {
    bytes: 400, count: 1, preferred: (item) => item.date === date,
  });
  assert.deepEqual(selected, [evidence[1]]);
});
