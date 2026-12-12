import assert from "node:assert/strict";
import test from "node:test";
import type { FrameworkDefinition } from "./framework";
import { parsePlan, rearrangePlanEntries, type PlanEntry } from "./planning.ts";
import { selectWholeClassFocus } from "./whole-class-focus.ts";
import { wholeClassActivities, WHOLE_CLASS_ACTIVITY_GUIDANCE } from "./whole-class-activities.ts";

const framework: FrameworkDefinition = {
  key: "independent",
  name: "A different school’s framework",
  assessmentLevels: [],
  areas: ["Finding things out", "Books and storytelling", "The studio"],
  areaDefinitions: [
    { id: "inquiry", name: "Finding things out", statements: [{ id: "sources", text: "Consult two useful sources" }] },
    { id: "stories", name: "Books and storytelling", statements: [{ id: "story", text: "Predicts the end of a story" }] },
    { id: "studio", name: "The studio", statements: [{ id: "art", text: "Uses lines to express a feeling" }] },
  ],
};
const entry: PlanEntry = {
  id: "tuesday",
  day: 1,
  frameworkId: "active",
  statementId: "story",
  area: "Books and storytelling",
  objective: "Predicts the end of a story",
  target: "Uses a picture clue to make a prediction",
  level: null,
  activity: "Pause on the page with the footprints in the class book. Point to one set and model a prediction.",
  resources: "Our class book, open to the footprints.",
  questions: "Whose footprints could they be?\nWhich clue makes you think that?",
  support: "Point to one trail and offer two possible characters.",
  stretch: "Use a second clue to check your prediction.",
  provocationSetup: "",
  provocationMaterials: "",
  provocationNotice: "",
};

const monday = "2026-12-14";
const tuesday = "2026-12-15";
const wednesday = "2026-12-16";
const base = {
  date: tuesday, framework, frameworkId: "active",
  learners: [{ id: "a", name: "AB" }, { id: "b", name: "CD" }],
  evidence: [],
  savedPlan: null,
  planUnavailable: false,
};

test("the saved plan provides the actual activity and materials, and a saved move changes its date", () => {
  const savedPlan = parsePlan({ week: monday, notes: "", entries: [entry] });
  const focus = selectWholeClassFocus({ ...base, savedPlan });
  assert.deepEqual(focus?.plan, { week: monday, entryId: entry.id, usesActivity: true });
  assert.equal(focus?.activity?.steps[1], entry.activity);
  assert.equal(focus?.activity?.materials, entry.resources);
  assert.equal(focus?.activity?.support, entry.support);
  assert.equal(focus?.activity?.stretch, entry.stretch);
  assert.equal(focus?.activity?.learningAim, entry.target);
  assert.match(focus?.reason ?? "", /saved for this day/);

  const moved = { ...savedPlan, entries: rearrangePlanEntries(savedPlan.entries, entry.id, 2) };
  assert.equal(selectWholeClassFocus({ ...base, savedPlan: moved })?.plan, null);
  assert.equal(selectWholeClassFocus({ ...base, date: wednesday, savedPlan: moved })?.plan?.entryId, entry.id);
  assert.equal(selectWholeClassFocus({ ...base, date: "2026-12-22", savedPlan })?.plan, null);
  assert.equal(selectWholeClassFocus({ ...base, date: "2026-12-19", savedPlan })?.plan, null);
});

test("choices follow exact objective coverage for the selected week and never infer attainment", () => {
  const evidence = [
    { learnerId: "a", observedOn: monday, frameworkMatches: [{ statementMatches: [{ statementId: "story" }, { statementId: "art" }] }] },
    { learnerId: "a", observedOn: "2026-12-12", frameworkMatches: [{ statementMatches: [{ statementId: "sources" }] }] },
    { learnerId: "b", observedOn: wednesday, frameworkMatches: [{ statementMatches: [{ statementId: "sources" }] }] },
    { learnerId: "outside-class", observedOn: monday, frameworkMatches: [{ statementMatches: [{ statementId: "sources" }] }] },
  ];
  const focus = selectWholeClassFocus({ ...base, evidence });
  assert.equal(focus?.area, "Finding things out");
  assert.equal(focus?.activity?.title, "What does each source tell us?");
  assert.match(focus?.reason ?? "", /no linked records/);
  assert.doesNotMatch(focus?.reason ?? "", /behind|struggling|cannot/);
  assert.deepEqual(focus?.relatedLearners, base.learners);
});

test("coverage gaps rotate across activity types and stale plans cannot override the active objective", () => {
  const areas = [monday, tuesday, wednesday].map((date) => selectWholeClassFocus({ ...base, date })?.area);
  assert.equal(new Set(areas).size, 3);
  const stale = { week: monday, notes: "", entries: [{ ...entry, frameworkId: "old", objective: "A different statement" }] };
  assert.equal(selectWholeClassFocus({ ...base, savedPlan: stale })?.plan, null);
  const blank = { ...stale, entries: [{ ...entry, activity: "", resources: "" }] };
  const linked = selectWholeClassFocus({ ...base, savedPlan: blank });
  assert.equal(linked?.plan?.usesActivity, false);
  assert.equal(linked?.activity?.title, "What might happen next?");
});

test("unfamiliar objectives remain tied to the active framework for the curriculum-only generator", () => {
  const custom = { ...framework, areaDefinitions: [{ id: "custom", name: "Local heritage", statements: [{ id: "special", text: "Identifies a landmark on a local map" }] }] };
  const focus = selectWholeClassFocus({ ...base, framework: custom, planUnavailable: true });
  assert.equal(focus?.objective, "Identifies a landmark on a local map");
  assert.equal(focus?.activity, null);
  assert.match(focus?.reason ?? "", /saved plan couldn’t be read/);
});

test("the teacher scripts and existing Planning AI share a versioned teaching brief", () => {
  assert.match(WHOLE_CLASS_ACTIVITY_GUIDANCE, /observable learning outcome/);
  assert.match(WHOLE_CLASS_ACTIVITY_GUIDANCE, /invitation most children can enter/);
  assert.match(WHOLE_CLASS_ACTIVITY_GUIDANCE, /readiness rather than age/);
  assert.match(wholeClassActivities.research.steps[0], /like to know more about/);
  assert.match(wholeClassActivities.research.steps[0], /partner/);
  assert.match(wholeClassActivities.research.support, /factual page/);
  for (const activity of Object.values(wholeClassActivities)) {
    assert.equal(activity.steps.length, 3);
    assert.equal(activity.questions.length, 2);
    assert.ok(Object.values(activity).every((part) => part.length > 0));
  }
});
