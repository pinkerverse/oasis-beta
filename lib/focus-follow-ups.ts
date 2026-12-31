import { contextEvidenceText } from "./context-evidence.ts";
import { replaceLearnerNamesWithInitials, getLearnerInitials, type LearnerNameParts } from "./learner-privacy.ts";

type FocusObservation = {
  id: string;
  observation_date: string;
  observation: unknown;
  framework_key: string | null;
  learner_ids: unknown;
  framework_matches: unknown;
  next_steps: unknown;
};

type Objective = { id: string; text: string };

export type FocusFollowUp = {
  observationId: string;
  observedOn: string;
  learnerInitials: string;
  objective: string;
  suggestion: string;
  evidence: string;
  reason: string;
};

export function followUpWindow(date: string) {
  const start = new Date(`${date}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 28);
  return start.toISOString().slice(0, 10);
}

function recordedObjectives(matches: unknown, objectives: Map<string, Objective>) {
  const ids = new Set<string>();
  if (!Array.isArray(matches)) return ids;
  for (const match of matches) {
    if (!Array.isArray(match?.statementMatches)) continue;
    for (const statement of match.statementMatches) {
      const objective = objectives.get(statement?.statementId);
      if (!objective) continue;
      // Ignore a reused identifier whose recorded wording no longer agrees with the active objective.
      const recordedText = typeof statement.statementText === "string" ? statement.statementText.trim() : "";
      if (recordedText === objective.text.trim()) ids.add(objective.id);
    }
  }
  return ids;
}

export function selectFocusFollowUps({
  date, frameworkKey, objectives, focusObjective, learners, observations,
}: {
  date: string;
  frameworkKey: string;
  objectives: Objective[];
  focusObjective?: string;
  learners: (LearnerNameParts & { id: string })[];
  observations: FocusObservation[];
}): FocusFollowUp[] {
  const beginning = followUpWindow(date);
  const active = new Map(learners.map((learner) => [learner.id, learner]));
  const objectiveIndex = new Map(objectives.map((objective) => [objective.id, objective]));
  const redact = (text: string) => replaceLearnerNamesWithInitials(text, learners);
  const evidence = observations.flatMap((record) => {
    if (record.framework_key !== frameworkKey ||
        record.observation_date < beginning || record.observation_date > date ||
        !Array.isArray(record.learner_ids) || !record.learner_ids.length ||
        record.learner_ids.some((id) => typeof id !== "string" || !active.has(id))) return [];
    return [{ record, objectives: recordedObjectives(record.framework_matches, objectiveIndex) }];
  });

  const latest = new Map<string, string>();
  for (const { record, objectives: ids } of evidence) {
    for (const learnerId of record.learner_ids as string[]) {
      for (const objectiveId of ids) {
        const key = `${learnerId}:${objectiveId}`;
        if ((latest.get(key) ?? "") < record.observation_date) latest.set(key, record.observation_date);
      }
    }
  }

  const candidates = evidence.flatMap(({ record, objectives: ids }) => {
    const learnerIds = record.learner_ids as string[];
    if (learnerIds.length !== 1 || ids.size !== 1 || record.observation_date === date ||
        !Array.isArray(record.next_steps)) return [];
    const learnerId = learnerIds[0];
    const objectiveId = [...ids][0];
    if (latest.get(`${learnerId}:${objectiveId}`) !== record.observation_date) return [];
    const snapshot = contextEvidenceText(record.observation, redact, 250);
    const suggestion = record.next_steps.slice(0, 4).map((item) => contextEvidenceText(item, redact, 280))
      .find((item) => item.split(/\s+/).length >= 6);
    if (!snapshot || !suggestion) return [];
    const objective = objectiveIndex.get(objectiveId)!;
    const alignsWithFocus = objective.text === focusObjective;
    const followUp: FocusFollowUp = {
      observationId: record.id,
      observedOn: record.observation_date,
      learnerInitials: getLearnerInitials(active.get(learnerId)),
      objective: objective.text,
      evidence: snapshot,
      suggestion,
      reason: alignsWithFocus
        ? "An earlier observation suggested this next step for the objective in this day’s focus."
        : "An earlier observation suggested this next step for an objective in the active framework.",
    };
    return [{ followUp, alignsWithFocus, learnerId }];
  }).sort((a, b) => Number(b.alignsWithFocus) - Number(a.alignsWithFocus) ||
    b.followUp.observedOn.localeCompare(a.followUp.observedOn) ||
    a.followUp.observationId.localeCompare(b.followUp.observationId));

  const selected: FocusFollowUp[] = [];
  const learnersShown = new Set<string>();
  const suggestionsShown = new Set<string>();
  for (const { followUp, learnerId } of candidates) {
    const wording = followUp.suggestion.toLocaleLowerCase();
    if (learnersShown.has(learnerId) || suggestionsShown.has(wording)) continue;
    learnersShown.add(learnerId);
    suggestionsShown.add(wording);
    selected.push(followUp);
    if (selected.length === 2) break;
  }
  return selected;
}
