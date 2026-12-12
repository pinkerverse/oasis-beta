import type { FrameworkDefinition } from "./framework";
import { mondayOf, type PlanEntry, type WeeklyPlan } from "./planning.ts";
import { wholeClassActivities, wholeClassActivityKey, type WholeClassActivity } from "./whole-class-activities.ts";

type FocusLearner = { id: string; name: string; stageId?: string };
type FocusEvidence = {
  learnerId: string;
  observedOn: string;
  frameworkMatches: Array<{ statementMatches?: Array<{ statementId?: string }> }>;
};

export type WholeClassFocus = {
  area: string;
  objective: string;
  activity: WholeClassActivity;
  reason: string;
  relatedLearners: FocusLearner[];
  plan: { week: string; entryId: string; usesActivity: boolean } | null;
};
type WholeClassSelection = Omit<WholeClassFocus, "activity"> & { activity: WholeClassActivity | null };

function plannedActivity(entry: PlanEntry, activity: WholeClassActivity | null): WholeClassActivity | null {
  if (!entry.activity) return activity;
  const questions = entry.questions.split(/\n+/).map((question) => question.trim()).filter(Boolean);
  return {
    title: `Quick start: ${entry.objective}`,
    learningAim: entry.target || entry.objective,
    materials: entry.resources || "The saved activity has no resource list. Use it as an oral or demonstration prompt only if it works without materials.",
    steps: [
      "Introduce the topic from your saved activity. Ask, “What have you seen or tried like this?” Give everyone a moment to tell a partner, point, or show an idea.",
      entry.activity,
      questions[0]
        ? `Pause after one quick try. Ask, “${questions[0].replace(/^[“"]|[”"]$/g, "")}” Invite children to show or tell a partner what they did.`
        : "Pause after one quick try. Invite two children to show or tell a partner what they did, then name the move that demonstrates today’s learning.",
    ],
    questions: [questions[0] || "What did you try?", questions[1] || "Can you show your partner how you did it?"],
    support: entry.support || "Model the first move beside the child. Let them point to a choice, try one part or show what they noticed.",
    stretch: entry.stretch || "Invite the child to try the same move independently, then show or tell a partner how they did it.",
    notice: `Look or listen for this in the children’s responses: ${entry.target || entry.objective}`,
  };
}

export function selectWholeClassFocus({
  date, framework, frameworkId, learners, evidence, savedPlan, planUnavailable,
}: {
  date: string;
  framework: FrameworkDefinition;
  frameworkId: string;
  learners: FocusLearner[];
  evidence: FocusEvidence[];
  savedPlan: WeeklyPlan | null;
  planUnavailable: boolean;
}): WholeClassSelection | null {
  const week = mondayOf(date);
  const day = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const learnerIds = new Set(learners.map((learner) => learner.id));
  const stages = new Set(learners.flatMap((learner) => learner.stageId ? [learner.stageId] : []));
  const links = new Map<string, Set<string>>();
  for (const record of evidence) {
    if (!learnerIds.has(record.learnerId) || record.observedOn < week || record.observedOn > date) continue;
    for (const match of record.frameworkMatches) {
      if (!Array.isArray(match.statementMatches)) continue;
      for (const statement of match.statementMatches) {
        if (!statement?.statementId) continue;
        const covered = links.get(statement.statementId) ?? new Set<string>();
        covered.add(record.learnerId);
        links.set(statement.statementId, covered);
      }
    }
  }

  const objectives = framework.areaDefinitions.flatMap((area) => area.statements.map((statement) => ({
    area: area.name,
    statement,
    key: wholeClassActivityKey(area.name, statement.text),
    covered: links.get(statement.id) ?? new Set<string>(),
  })));
  const planned = savedPlan?.week === week
    ? savedPlan.entries.flatMap((entry) => {
        if (entry.day !== day) return [];
        const objective = objectives.find(({ area, statement }) =>
          statement.id === entry.statementId &&
          (entry.frameworkId === frameworkId || (area === entry.area && statement.text === entry.objective))
        );
        if (!objective) return [];
        const activity = plannedActivity(entry, objective.key ? wholeClassActivities[objective.key] : null);
        return [{ objective, activity, entry }];
      }).sort((a, b) => Number(Boolean(b.entry.activity)) - Number(Boolean(a.entry.activity)) ||
        Number(Boolean(b.activity)) - Number(Boolean(a.activity)) ||
        a.objective.covered.size - b.objective.covered.size)[0]
    : undefined;

  // Prefer objectives suitable for a short burst and represented in the class's
  // stages. Rotate among equally under-observed activities across the week.
  const suitableStages = objectives.filter(({ statement }) =>
    (!stages.size || !statement.stageIds?.length || statement.stageIds.some((stage) => stages.has(stage))));
  const libraryCandidates = suitableStages.filter(({ key }) => key);
  const candidates = libraryCandidates.length ? libraryCandidates : suitableStages;
  const leastCoverage = Math.min(...candidates.map(({ covered }) => covered.size));
  const leastCovered = candidates.filter(({ covered }) => covered.size === leastCoverage);
  const activityGroups = [...Map.groupBy(leastCovered, ({ key }) => key).values()];
  const group = activityGroups.length ? activityGroups[day % activityGroups.length] : [];
  const objective = planned?.objective ?? (group.length ? group[Math.floor(day / activityGroups.length) % group.length] : undefined);
  if (!objective) return null;

  const activity = planned?.activity ?? (objective.key ? wholeClassActivities[objective.key] : null);
  const relatedLearners = learners.filter(({ id }) => !objective.covered.has(id)).slice(0, 3);
  const coverage = learners.length
    ? objective.covered.size === 0
      ? "There are no linked records for this objective in the class evidence checked for this week."
      : `This week’s evidence checked so far links this objective to ${objective.covered.size} of ${learners.length} learners.`
    : "Add learners to see class evidence coverage for this objective.";
  const selection = planned
    ? planned.entry.activity
      ? "This quick start uses the activity saved for this day in Weekly Planning."
      : "This day’s saved plan includes this objective. OASIS suggested a short activity to introduce it."
    : planUnavailable
      ? "The saved plan couldn’t be read. This activity uses an objective from the active framework."
      : "OASIS chose an objective with low recorded coverage among the ones considered for this class.";
  return {
    area: objective.area,
    objective: objective.statement.text,
    activity,
    reason: `${selection} ${coverage} ${relatedLearners.length ? "The learners shown are a starting point for collecting evidence." : ""}`.trim(),
    relatedLearners,
    plan: planned ? { week, entryId: planned.entry.id, usesActivity: Boolean(planned.entry.activity) } : null,
  };
}
