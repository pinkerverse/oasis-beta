import assert from "node:assert/strict";
import test from "node:test";

import { askOasisTrialModel, reportingTrialModel, writingModelOptions } from "./oasis-trial-models.ts";

test("reporting and Ask OASIS use their own GPT-5.4 trial models", () => {
  assert.equal(reportingTrialModel, "gpt-5.4");
  assert.equal(askOasisTrialModel, "gpt-5.4-mini");
  for (const model of [reportingTrialModel, askOasisTrialModel, "gpt-5.4-2026-03-05"]) {
    assert.deepEqual(writingModelOptions(model, 0), { model, reasoning: { effort: "none" } });
  }
});

test("a legacy model override keeps its existing temperature", () => {
  assert.deepEqual(writingModelOptions("gpt-4.1-mini", 0), { model: "gpt-4.1-mini", temperature: 0 });
  assert.deepEqual(writingModelOptions("gpt-4.1-mini"), { model: "gpt-4.1-mini" });
  assert.deepEqual(writingModelOptions("gpt-5-mini", 0), { model: "gpt-5-mini" });
});
