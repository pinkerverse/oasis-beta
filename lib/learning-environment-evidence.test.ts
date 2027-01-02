import assert from "node:assert/strict";
import test from "node:test";
import { createFrameworkAreaResolver } from "./framework-area-matching.ts";
import { namedLearningEnvironments, summariseLearningAreaCoverage, summariseLearningEnvironments } from "./learning-environment-evidence.ts";

test("routine wording and curriculum coverage use the same rules as Classroom Intelligence", () => {
  const learners = new Set(["a", "b"]);
  const areas = ["Mathematics", "Literacy"];
  const resolveArea = createFrameworkAreaResolver([
    { name: "Mathematics", statements: [{ id: "count" }] }, { name: "Literacy" },
  ]);
  const classRecords = [
    { id: "1", observation: "At snack the children counted out cups.", learner_ids: ["a", "b"],
      framework_matches: [{ statementMatches: [{ statementId: "count" }] }, { strand: "Mathematics" }] },
    { id: "2", observation: "A wrote a menu in the kitchen.", learner_ids: ["a"], framework_matches: [{ strand: "Literacy" }] },
  ];
  const ownRecords = classRecords.slice(1);
  const routines = (records: typeof classRecords) => summariseLearningEnvironments(records, learners, resolveArea)
    .environments.find(({ id }) => id === "routines");
  assert.deepEqual(namedLearningEnvironments("What should I notice during routines and transitions?").map(({ id }) => id), ["routines"]);
  assert.equal(routines(classRecords)?.evidenceRecords, 1);
  assert.equal(routines(ownRecords)?.evidenceRecords, 0);
  assert.equal(routines(classRecords)?.learnersObserved, 2);
  assert.deepEqual(summariseLearningAreaCoverage(classRecords, learners, areas, resolveArea), [
    { area: "Mathematics", learnersObserved: 2, evidenceRecords: 1 },
    { area: "Literacy", learnersObserved: 1, evidenceRecords: 1 },
  ]);
});
