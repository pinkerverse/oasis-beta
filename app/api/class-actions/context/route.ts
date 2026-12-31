import { followUpWindow, selectFocusFollowUps } from "@/lib/focus-follow-ups";
import type { FrameworkDefinition } from "@/lib/framework";
import { loadPlanningFramework } from "@/lib/planning-server";
import { mondayOf, parsePlan } from "@/lib/planning";
import { selectWholeClassFocus } from "@/lib/whole-class-focus";
import { generateWholeClassActivity } from "@/lib/whole-class-activity-generator";
import { getLearnerInitials } from "@/lib/learner-privacy";
import {
  getCurrentWorkspaceContext,
  isSchoolAdmin,
} from "@/lib/supabase/current-workspace";
import { createClient } from "@/lib/supabase/server";
import {
  contextualAssessmentLabel,
  resolveLearnerDevelopmentContext,
  resolveStatementExpectation,
} from "@/lib/learner-development-context";

export const dynamic = "force-dynamic";

type FrameworkMatch = {
  strand?: string;
  assessmentStatus?: string;
  finalLevel?: string;
  suggestedLevel?: string;
  teacherOverride?: string;
  statementMatches?: Array<{
    statementId?: string;
    statementText?: string;
    developmentalLevel?: number | null;
  }>;
};

type EvidenceRecord = {
  learnerId: string;
  observedOn: string;
  frameworkMatches: FrameworkMatch[];
  directObservation: boolean;
};

function localDateKey(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function mondayKey(now = new Date()) {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return localDateKey(monday);
}

function matches(value: unknown): FrameworkMatch[] {
  return Array.isArray(value)
    ? value.filter(
        (entry): entry is FrameworkMatch =>
          Boolean(entry) && typeof entry === "object"
      )
    : [];
}

function statusIndex(value: string, labels: string[]) {
  const normalized = value.trim().toLowerCase();
  return labels.findIndex((label) => label.trim().toLowerCase() === normalized);
}

function createFocusItems({
  assessmentLabels,
  evidence,
  framework,
  learners,
  expectationMode,
  referenceDate,
}: {
  assessmentLabels: string[];
  evidence: EvidenceRecord[];
  framework: FrameworkDefinition;
  learners: Array<{
    id: string;
    firstName: string | null;
    lastName: string | null;
    dateOfBirth: string | null;
    className: string | null;
  }>;
  expectationMode?: string | null;
  referenceDate: Date;
}) {
  const dateKey = localDateKey(referenceDate);
  const weekStart = mondayKey(referenceDate);
  const daySeed = Math.floor(Date.parse(dateKey) / 86_400_000);
  const areas = framework.areaDefinitions.filter(
    (area) =>
      !/characteristics of effective teaching and learning/i.test(area.name)
  );

  return learners
    .map((learner, learnerIndex) => {
      const developmentContext = resolveLearnerDevelopmentContext({
        className: learner.className,
        dateOfBirth: learner.dateOfBirth,
        framework,
        referenceDate,
      });
      const learnerEvidence = evidence
        .filter((record) => record.learnerId === learner.id && record.observedOn <= dateKey)
        .sort((first, second) =>
          second.observedOn.localeCompare(first.observedOn)
        );
      const weeklyObservationCount = learnerEvidence.filter(
        (record) =>
          record.directObservation && record.observedOn >= weekStart
      ).length;
      const areaCounts = new Map<string, number>();
      const latestByArea = new Map<
        string,
        { match: FrameworkMatch; observedOn: string }
      >();

      for (const record of learnerEvidence) {
        for (const match of record.frameworkMatches) {
          if (!match.strand) continue;
          areaCounts.set(match.strand, (areaCounts.get(match.strand) ?? 0) + 1);
          if (!latestByArea.has(match.strand)) {
            latestByArea.set(match.strand, {
              match,
              observedOn: record.observedOn,
            });
          }
        }
      }

      const latest = learnerEvidence
        .flatMap((record) =>
          record.frameworkMatches.map((match) => ({ match, record }))
        )
        .find(({ match }) => Boolean(match.strand));
      const latestStatus = latest
        ? latest.match.teacherOverride ||
          latest.match.finalLevel ||
          latest.match.assessmentStatus ||
          latest.match.suggestedLevel ||
          ""
        : "";
      const latestStatement = latest?.match.statementMatches?.[0];
      const latestStatementDefinition = latestStatement?.statementId
        ? framework.areaDefinitions
            .flatMap((area) => area.statements)
            .find((statement) => statement.id === latestStatement.statementId)
        : undefined;
      const contextualLatestStatus = latestStatementDefinition
        ? contextualAssessmentLabel({
            assessmentLabels,
            context: developmentContext,
            developmentalLevel: latestStatement?.developmentalLevel ?? null,
            expectationMode,
            statement: latestStatementDefinition,
          })
        : null;
      const effectiveStatus = contextualLatestStatus ?? latestStatus;
      const latestStatusIndex = statusIndex(effectiveStatus, assessmentLabels);
      const latestAreaCount = latest?.match.strand
        ? areaCounts.get(latest.match.strand) ?? 0
        : 0;
      const kind =
        latest && latestStatusIndex >= 0 &&
        latestStatusIndex < Math.max(1, Math.ceil(assessmentLabels.length / 2))
          ? "Support"
          : latest && latestStatusIndex === assessmentLabels.length - 1 && latestAreaCount >= 2
            ? "Stretch"
            : "Observe";
      const selectedArea =
        kind === "Observe"
          ? [...areas].sort((first, second) => {
              const countDifference =
                (areaCounts.get(first.name) ?? 0) -
                (areaCounts.get(second.name) ?? 0);
              if (countDifference !== 0) return countDifference;
              const firstDate = latestByArea.get(first.name)?.observedOn ?? "";
              const secondDate = latestByArea.get(second.name)?.observedOn ?? "";
              return firstDate.localeCompare(secondDate);
            })[0]
          : areas.find((area) => area.name === latest?.match.strand) ?? areas[0];
      const latestStatementBelongsToSelectedArea =
        latest?.match.strand === selectedArea?.name;
      const eligibleStatements = (selectedArea?.statements ?? []).filter(
        (candidate) =>
          !candidate.stageIds?.length ||
          !developmentContext.expectationStage ||
          candidate.stageIds.includes(developmentContext.expectationStage.id)
      );
      const statementPool = eligibleStatements.length
        ? eligibleStatements
        : selectedArea?.statements ?? [];
      const statement =
        kind !== "Observe" &&
        latestStatement &&
        latestStatementBelongsToSelectedArea
          ? selectedArea?.statements.find(
              (candidate) => candidate.id === latestStatement.statementId
            )
          : statementPool.length
            ? statementPool[
                (daySeed + learnerIndex) % statementPool.length
              ]
            : undefined;
      const orderedProgression = [...(statement?.progression ?? [])].sort(
        (first, second) => first.level - second.level
      );
      const expectation = statement
        ? resolveStatementExpectation({
            context: developmentContext,
            expectationMode,
            statement,
          })
        : null;
      const currentLevel = latestStatementBelongsToSelectedArea
        ? latestStatement?.developmentalLevel ?? null
        : null;
      const targetLevel = expectation
        ? kind === "Stretch" && currentLevel !== null
          ? currentLevel >= expectation.range.maxExpectedLevel
            ? currentLevel
            : Math.min(
                expectation.range.maxExpectedLevel,
                Math.max(expectation.targetLevel, currentLevel + 1)
              )
          : expectation.targetLevel
        : kind === "Stretch"
          ? orderedProgression.at(-1)?.level
          : orderedProgression[0]?.level;
      const progression =
        orderedProgression.find((level) => level.level === targetLevel) ??
        orderedProgression.find((level) => level.level >= (targetLevel ?? 0)) ??
        orderedProgression.at(-1);
      const frameworkStatement =
        statement?.text ||
        (latestStatementBelongsToSelectedArea
          ? latestStatement?.statementText
          : undefined) ||
        selectedArea?.name ||
        "Current learning";
      const lookFor =
        progression?.descriptors.filter(Boolean).join(" · ") ||
        statement?.guidance ||
        frameworkStatement;

      return {
        guidanceId: `${dateKey}:${learner.id}:${kind.toLowerCase()}`,
        learnerId: learner.id,
        learnerName: `${learner.firstName ?? ""}${learner.lastName ?? ""}` || "Learner",
        kind,
        area: selectedArea?.name ?? "Current learning",
        reason:
          kind === "Support"
            ? "Recent evidence is developing toward this learner’s age-appropriate expectation."
            : kind === "Stretch"
              ? "Repeated evidence suggests a deeper application may be useful."
              : "This is one of the learner’s least represented areas this week.",
        frameworkStatementId: statement?.id ?? latestStatement?.statementId ?? null,
        frameworkStatement,
        developmentalLevel:
          progression?.level ?? latestStatement?.developmentalLevel ?? null,
        progressionLabel: progression?.label ?? null,
        readinessLabel:
          kind === "Support"
            ? "Build confidence"
            : kind === "Stretch"
              ? "Ready to deepen"
              : "Notice naturally",
        lookFor,
        prompt: null,
        weeklyObservationCount,
      };
    })
    .sort(
      (first, second) =>
        first.weeklyObservationCount - second.weeklyObservationCount ||
        first.learnerName.localeCompare(second.learnerName)
    )
    .slice(0, 8);
}

export async function GET(request: Request) {
  const context = await getCurrentWorkspaceContext();

  if (!context) {
    return Response.json(
      { error: "Sign in to your class to use classroom actions." },
      { status: 401 }
    );
  }

  const params = new URL(request.url).searchParams;
  const focusDate = params.get("wholeClassDate");
  const learnerFocusDate = params.get("focusDate");
  let referenceDate = new Date();
  let planWeek: string | null = null;
  try {
    if (focusDate !== null) planWeek = mondayOf(focusDate);
    if (learnerFocusDate !== null) {
      mondayOf(learnerFocusDate);
      referenceDate = new Date(`${learnerFocusDate}T12:00:00`);
    }
  } catch {
    return Response.json({ error: "Choose a valid date for Daily Focus." }, { status: 400 });
  }

  try {
    const db = await createClient();
    const frameworkRecord = await loadPlanningFramework(context);
    let learnerQuery = db
      .from("learners")
      .select("id, first_name, last_name, date_of_birth, class_name")
      .eq("school_id", context.schoolId)
      .eq("active", true);
    learnerQuery = isSchoolAdmin(context.role)
      ? learnerQuery.or(
          `workspace_id.eq.${context.workspaceId},workspace_id.is.null`
        )
      : learnerQuery.eq("workspace_id", context.workspaceId);

    let observationQuery = db
      .from("observations")
      .select(
        "learner_ids, observation_date, created_at, framework_matches, review_status"
      )
      .eq("school_id", context.schoolId)
      .eq("review_status", "confirmed");
    observationQuery = isSchoolAdmin(context.role)
      ? observationQuery.or(
          `workspace_id.eq.${context.workspaceId},workspace_id.is.null`
        )
      : observationQuery.eq("workspace_id", context.workspaceId);

    // A small narrative window for continuity, separate from coverage counts.
    // Use the exact current workspace for text, including for school admins.
    const followUpQuery = focusDate ? db.from("observations")
      .select("id,observation,observation_date,framework_key,learner_ids,framework_matches,next_steps")
      .eq("school_id", context.schoolId).eq("workspace_id", context.workspaceId)
      .eq("review_status", "confirmed").eq("processing_status", "completed")
      .gte("observation_date", followUpWindow(focusDate)).lte("observation_date", focusDate)
      .order("observation_date", { ascending: false }).order("id").limit(96) : null;

    const [learnerResult, observationResult, noteResult, settingsResult, planResult, followUpResult] =
      await Promise.all([
        learnerQuery.order("first_name"),
        observationQuery
          .order("observation_date", { ascending: false })
          .limit(500),
        db
          .from("learner_teacher_notes")
          .select("learner_id, observed_on, framework_matches")
          .eq("school_id", context.schoolId)
          .eq("workspace_id", context.workspaceId)
          .order("observed_on", { ascending: false })
          .limit(500),
        db
          .from("school_assessment_settings")
          .select("status_labels, expectation_mode, expected_observations_per_learner_per_week")
          .eq("school_id", context.schoolId)
          .maybeSingle(),
        planWeek ? db.from("weekly_plans").select("document")
          .eq("school_id", context.schoolId)
          .eq("workspace_id", context.workspaceId)
          .eq("week_start", planWeek)
          .maybeSingle() : null,
        followUpQuery,
      ]);

    if (learnerResult.error || observationResult.error || noteResult.error) {
      throw new Error("Class action data could not be loaded.");
    }

    const learners = (learnerResult.data ?? []).map((learner) => ({
      id: learner.id as string,
      firstName: learner.first_name as string | null,
      lastName: learner.last_name as string | null,
      dateOfBirth: learner.date_of_birth as string | null,
      className: learner.class_name as string | null,
    }));
    const evidence: EvidenceRecord[] = [
      ...(observationResult.data ?? []).flatMap((observation) =>
        (Array.isArray(observation.learner_ids)
          ? observation.learner_ids
          : []
        ).flatMap((learnerId) =>
          typeof learnerId === "string"
            ? [
                {
                  learnerId,
                  observedOn:
                    observation.observation_date ||
                    observation.created_at?.slice(0, 10) ||
                    "",
                  frameworkMatches: matches(observation.framework_matches),
                  directObservation: true,
                },
              ]
            : []
        )
      ),
      ...(noteResult.data ?? []).map((note) => ({
        learnerId: note.learner_id as string,
        observedOn: (note.observed_on as string) || "",
        frameworkMatches: matches(note.framework_matches),
        directObservation: false,
      })),
    ];
    if (focusDate !== null) {
      let savedPlan = null;
      let planUnavailable = Boolean(planResult?.error);
      if (planResult?.data?.document) {
        try {
          savedPlan = parsePlan(planResult.data.document);
        } catch {
          planUnavailable = true;
        }
      }
      const referenceDate = new Date(`${focusDate}T12:00:00`);
      const selection = selectWholeClassFocus({
        date: focusDate,
        framework: frameworkRecord.definition,
        frameworkId: frameworkRecord.id,
        learners: learners.map((learner) => ({
          id: learner.id,
          name: getLearnerInitials(learner),
          stageId: resolveLearnerDevelopmentContext({
            className: learner.className,
            dateOfBirth: learner.dateOfBirth,
            framework: frameworkRecord.definition,
            referenceDate,
          }).expectationStage?.id,
        })),
        evidence,
        savedPlan,
        planUnavailable,
      });
      const activity = selection && (selection.activity ??
        await generateWholeClassActivity(selection.area, selection.objective));
      const followUps = selectFocusFollowUps({
        date: focusDate, frameworkKey: frameworkRecord.definition.key,
        objectives: frameworkRecord.definition.areaDefinitions.flatMap((area) => area.statements),
        focusObjective: selection?.objective, learners, observations: followUpResult?.data ?? [],
      });
      return Response.json({
        wholeClassFocus: activity ? { ...selection, activity } : null,
        followUps,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const configuredLabels = Array.isArray(settingsResult.data?.status_labels)
      ? settingsResult.data.status_labels.filter(
          (label): label is string => typeof label === "string" && Boolean(label.trim())
        )
      : [];
    const assessmentLabels =
      configuredLabels.length >= 2
        ? configuredLabels
        : [...frameworkRecord.definition.assessmentLevels]
            .sort((first, second) => first.order - second.order)
            .map((level) => level.label);
    const weeklyTarget = Math.max(
      1,
      Number(
        settingsResult.data?.expected_observations_per_learner_per_week ?? 2
      ) || 2
    );
    const weekStart = mondayKey(referenceDate);
    const dateKey = localDateKey(referenceDate);
    const weeklyCounts = Object.fromEntries(
      learners.map((learner) => [
        learner.id,
        evidence.filter(
          (record) =>
            record.directObservation &&
            record.learnerId === learner.id &&
            record.observedOn >= weekStart &&
            record.observedOn <= dateKey
        ).length,
      ])
    );

    return Response.json(
      {
        learners,
        focusDate: dateKey,
        frameworkKey: frameworkRecord.definition.key,
        weeklyTarget,
        weeklyCounts,
        focusItems: createFocusItems({
          assessmentLabels,
          evidence,
          framework: frameworkRecord.definition,
          learners,
          expectationMode: settingsResult.data?.expectation_mode,
          referenceDate,
        }),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Classroom actions could not be loaded.",
      },
      { status: 503 }
    );
  }
}
