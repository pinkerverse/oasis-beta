import { resolveAssistantLearner } from "@/lib/ask-oasis-learner";
import { requestedCoveragePeriod, schoolTermCoverage } from "@/lib/ask-oasis-coverage-period";
import { contextEvidenceText } from "@/lib/context-evidence";
import { contextTerms, mentionedObservationDate, selectContext, serializedBytes } from "@/lib/context-relevance";
import { loadImportedLearnerContext } from "@/lib/document-import-server";
import type { FrameworkDefinition } from "@/lib/framework";
import { createFrameworkAreaResolver } from "@/lib/framework-area-matching";
import { resolveLearnerDevelopmentContext } from "@/lib/learner-development-context";
import { getLearnerInitials, replaceLearnerNamesWithInitials } from "@/lib/learner-privacy";
import { namedLearningEnvironments, summariseLearningAreaCoverage, summariseLearningEnvironments } from "@/lib/learning-environment-evidence";
import { localDateKey } from "@/lib/observation-inbox";
import { mondayOf, upcomingMonday } from "@/lib/planning";
import { isSchoolAdmin, type CurrentWorkspaceContext } from "@/lib/supabase/current-workspace";
import { createClient } from "@/lib/supabase/server";
import { englishVariant, requestedWritingContext } from "@/lib/writing-memory";
import { loadWritingMemory, writingGuidance } from "@/lib/writing-memory-server";

type ContextRequest =
  | { task: "chat"; learnerId: string | null; question: string; previousQuestion?: string; previousLearnerId: string | null }
  | { task: "briefing" }
  | { task: "report"; learnerId: string; sections: string[]; query?: string; languageVariant?: unknown };

type RecordValue = Record<string, unknown>;

type ObservationRow = {
  id: string;
  observation: string | null;
  observation_date: string | null;
  created_at: string;
  learner_ids: unknown;
  framework_matches: unknown;
  next_steps: unknown;
  created_by?: string | null;
  teacher_notes?: string | null;
};

function asRecord(value: unknown): RecordValue {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function compact(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, limit) : "";
}

type SafeText = (value: unknown, limit: number) => string;

function savedAssessments(value: unknown, safe: SafeText) {
  return list(value).slice(0, 8).map(asRecord).flatMap((match) => {
    const judgement = safe(match.teacherOverride || match.finalLevel || match.assessmentStatus, 80);
    const objectives = list(match.statementMatches).slice(0, 6).map(asRecord).flatMap((statement) => {
      const id = compact(statement.statementId, 150);
      const objective = safe(statement.statementText, 180);
      return id && objective ? [{
        id, objective,
        progressionLevel: Number.isInteger(statement.developmentalLevel) ? statement.developmentalLevel as number : null,
      }] : [];
    });
    const strand = safe(match.strand, 100);
    return judgement && (objectives.length || strand) ? [{
      strand, judgement, objectives,
      provenance: match.teacherOverride || match.source === "teacher" ? "teacher_judgement" : "recorded_framework_match",
    }] : [];
  });
}

function historicalText(value: unknown, safe: SafeText) {
  const report = asRecord(value);
  return [
    ...list(report.sections).slice(0, 16).map(asRecord).flatMap((section) => [section.text, ...list(section.bullets).slice(0, 8)]),
    ...list(report.learnerProfile).slice(0, 8).map(asRecord).map((section) => section.text),
    ...[report.introduction, report.communication, report.thinking, ...list(report.unitsOfInquiry).slice(0, 4), report.conclusion]
      .map((section) => asRecord(section).text),
  ].map((text) => safe(text, 850)).filter(Boolean).join("\n");
}

async function assembleOasisContext(scope: CurrentWorkspaceContext, request: ContextRequest) {
  const db = await createClient();
  const selectedId = "learnerId" in request ? request.learnerId : null;
  const report = request.task === "report";
  const briefing = request.task === "briefing";
  const includeLegacy = isSchoolAdmin(scope.role);
  const legacyScope = `workspace_id.eq.${scope.workspaceId},workspace_id.is.null`;

  let rosterQuery = db.from("learners").select("id, first_name, last_name, class_name, date_of_birth")
    .eq("school_id", scope.schoolId).eq("active", true);
  rosterQuery = includeLegacy ? rosterQuery.or(legacyScope) : rosterQuery.eq("workspace_id", scope.workspaceId);
  const roster = await rosterQuery;
  if (roster.error) throw new Error("Class evidence could not be loaded.");
  const learners = roster.data ?? [];
  if (selectedId && !learners.some(({ id }) => id === selectedId)) return null;
  const identities = learners.map((item) => ({ firstName: item.first_name, lastName: item.last_name }));
  const labels = new Map(learners.map((item, index) => [item.id, getLearnerInitials(identities[index])]));
  const redact = (text: string) => replaceLearnerNamesWithInitials(text, identities);
  const focus = request.task === "chat" ? resolveAssistantLearner(
    request.question, learners.map(({ id }) => ({ id, initials: labels.get(id) ?? "" })),
    selectedId, request.previousLearnerId,
  ) : null;
  if (focus && focus.kind !== "class" && focus.kind !== "learner") return { clarification: focus, redact };
  const learnerId = focus ? focus.kind === "learner" ? focus.id : null : selectedId;
  const classChat = request.task === "chat" && focus?.kind === "class";
  const learner = learnerId ? learners.find((item) => item.id === learnerId) : null;
  const safe: SafeText = (value, limit) => contextEvidenceText(value, redact, limit);
  const chatSearch = request.task === "chat"
    ? [request.question, learnerId === request.previousLearnerId ? request.previousQuestion : ""].filter(Boolean).join(" ")
    : "";
  const writingAudience = request.task === "report" ? "reports"
    : request.task === "chat" ? requestedWritingContext(request.question)
      ?? (/^(?:make|try|shorten|expand)\b/i.test(request.question.trim()) ? requestedWritingContext(chatSearch) : undefined)
      : undefined;
  const topics = request.task === "report"
    ? [...request.sections, safe(request.query, 700)].filter(Boolean)
    : request.task === "chat" ? [safe(chatSearch, 700)] : [];
  const now = new Date();
  const date = localDateKey(now);
  const coveragePeriod = request.task === "chat" && classChat
    ? requestedCoveragePeriod(request.question) ?? (request.previousLearnerId === null && /^(?:and\b|how about\b|what about\b)/i.test(request.question.trim())
      ? requestedCoveragePeriod(request.previousQuestion ?? "") : undefined)
    : undefined;
  let termCoverage: ReturnType<typeof schoolTermCoverage> = null;
  const termRequested = coveragePeriod === "term" || coveragePeriod === "previous-term";
  if (termRequested) {
    const academicYear = await db.from("school_academic_years").select("id")
      .eq("school_id", scope.schoolId).eq("is_current", true).maybeSingle();
    if (academicYear.error) throw new Error("The school calendar could not be loaded.");
    if (academicYear.data) {
      const terms = await db.from("school_terms").select("name, start_date, end_date").eq("academic_year_id", academicYear.data.id);
      if (terms.error) throw new Error("The school calendar could not be loaded.");
      termCoverage = schoolTermCoverage(terms.data ?? [], date, coveragePeriod);
    }
  }
  function observationQuery(coverageOnly = false) {
    let query = db.from("observations")
      .select<string, ObservationRow>(coverageOnly
        ? "id, observation, learner_ids, framework_matches, created_by"
        : report
        ? "id, observation, observation_date, created_at, learner_ids, framework_matches, next_steps, teacher_notes"
        : "id, observation, observation_date, created_at, learner_ids, framework_matches, next_steps")
      .eq("school_id", scope.schoolId).eq("review_status", "confirmed");
    query = includeLegacy ? query.or(legacyScope) : query.eq("workspace_id", scope.workspaceId);
    if (learnerId) query = query.contains("learner_ids", [learnerId]);
    if (briefing) {
      query = query.gte("observation_date", localDateKey(new Date(now.getTime() - 6 * 86_400_000)))
        .lte("observation_date", localDateKey(now));
    }
    if (termCoverage) query = query.gte("observation_date", termCoverage.from).lte("observation_date", termCoverage.through);
    return query.order("observation_date", { ascending: false }).order("id");
  }

  const historicalSearch = request.task === "chat" ? chatSearch
    : request.task === "report" ? request.query || (request.sections.length === 1 ? request.sections[0] : "") : "";
  const searchTerms = contextTerms(safe(historicalSearch, 600)).slice(0, 4);
  const coverageStart = new Date(now);
  coverageStart.setDate(coverageStart.getDate() - 27);
  const coverageFrom = localDateKey(coverageStart);
  const coverageLimit = 200;
  function coverageQuery() {
    return observationQuery(true).gte("observation_date", coverageFrom).lte("observation_date", date).limit(coverageLimit + 1);
  }
  async function loadTermObservations() {
    const rows: ObservationRow[] = [];
    for (let offset = 0; ; offset += coverageLimit) {
      const page = await observationQuery(true).range(offset, offset + coverageLimit - 1);
      if (page.error) throw new Error("Term observations could not be loaded.");
      rows.push(...page.data);
      if (page.data.length < coverageLimit) return rows;
    }
  }
  const requestedDate = request.task === "report" && request.query ? mentionedObservationDate(request.query, date) : undefined;
  const [recent, matches, dated, frameworkRow, settingsRow, plans, baselines, notes, history, priorPtc, documents, writingMemory, classCoverageRows, ownCoverageRows, termRows] = await Promise.all([
    observationQuery().limit(report ? 100 : 48),
    searchTerms.length ? observationQuery()
      .or(searchTerms.map((term) => `observation.ilike.*${term}*`).join(",")).limit(24) : null,
    requestedDate ? observationQuery().eq("observation_date", requestedDate).limit(24) : null,
    db.from("framework_versions").select("id, definition").eq("school_id", scope.schoolId).eq("status", "active").maybeSingle(),
    db.from("school_assessment_settings").select("status_labels, expectation_mode").eq("school_id", scope.schoolId).maybeSingle(),
    db.from("weekly_plans").select("week_start, document").eq("school_id", scope.schoolId).eq("workspace_id", scope.workspaceId)
      .in("week_start", [mondayOf(date), upcomingMonday(date)]).order("week_start").limit(2),
    learnerId ? db.from("learner_baselines").select("baseline_date, framework_version_id, assessment_data, source")
      .eq("school_id", scope.schoolId).eq("learner_id", learnerId)
      .order("baseline_date", { ascending: false }).limit(2) : null,
    report && learnerId ? db.from("learner_teacher_notes")
      .select("id, observed_on, note, context, attainment_signal, support_level, pattern, framework_matches")
      .eq("school_id", scope.schoolId).eq("workspace_id", scope.workspaceId).eq("learner_id", learnerId)
      .order("observed_on", { ascending: false }).order("id").limit(36) : null,
    report && learnerId ? db.from("learner_report_history").select("id, report_data, report_kind, generated_at")
      .eq("school_id", scope.schoolId).eq("workspace_id", scope.workspaceId).eq("learner_id", learnerId)
      .order("generated_at", { ascending: false }).limit(6) : null,
    report && learnerId ? db.from("learner_report_history").select("report_data")
      .eq("school_id", scope.schoolId).eq("workspace_id", scope.workspaceId).eq("learner_id", learnerId)
      .eq("report_kind", "ptc").order("generated_at", { ascending: false }).limit(1).maybeSingle() : null,
    report && learnerId ? loadImportedLearnerContext(scope, learnerId, identities) : [],
    writingAudience ? loadWritingMemory(db, scope) : null,
    classChat && !termRequested ? coverageQuery() : null,
    classChat && !termRequested ? coverageQuery().eq("created_by", scope.userId) : null,
    termCoverage ? loadTermObservations() : null,
  ]);
  if (recent.error || matches?.error || dated?.error || notes?.error || history?.error || priorPtc?.error || frameworkRow.error || settingsRow.error || plans.error || baselines?.error) {
    throw new Error("Learner evidence could not be loaded.");
  }

  const observationRows = [...new Map([...(dated?.data ?? []), ...(recent.data ?? []), ...(matches?.data ?? [])].map((row) => [row.id, row])).values()];
  const moments = new Set<string>();
  const observationRoster = new Map<string, string[]>();
  const candidates = observationRows.flatMap((row) => {
    const text = safe(row.observation, report ? 1450 : 800);
    const date = row.observation_date || row.created_at;
    const moment = `${date?.slice(0, 10)}:${text.toLowerCase()}`;
    if (!text || (report && moments.has(moment))) return [];
    moments.add(moment);
    const assessments = savedAssessments(row.framework_matches, safe);
    const rosterIds = list(row.learner_ids).filter((id): id is string => typeof id === "string" && labels.has(id));
    if (classChat) observationRoster.set(row.id, rosterIds);
    return [{
      id: row.id, date, observation: text,
      learners: rosterIds.map((id) => labels.get(id)).filter(Boolean),
      assessments,
      suggestedNextSteps: classChat ? [] : list(row.next_steps).slice(0, 4).map((step) => safe(step, 220)).filter(Boolean),
      privateCalibration: report ? safe(row.teacher_notes, 450) : "",
    }];
  });
  const representedLearners = (item: { id: string }) => observationRoster.get(item.id) ?? [];
  const selected = selectContext(candidates, topics, (item) =>
    [item.observation,
      ...(classChat ? namedLearningEnvironments(item.observation).map(({ label }) => label) : []),
      ...item.assessments.flatMap((match) => [match.strand, ...match.objectives.map((objective) => objective.objective)])].join(" "),
  report ? { bytes: 16_000, count: 32, preferred: (item) => !!requestedDate && item.date?.slice(0, 10) === requestedDate }
    : { bytes: 7_800, count: 18, coverageKeys: classChat ? representedLearners : undefined });
  const classEvidenceCoverage = classChat ? {
    activeLearners: learners.length,
    learnersInObservationSample: new Set(selected.flatMap(representedLearners)).size,
  } : undefined;
  const observations = selected.map(({ id, date, observation, learners }) => ({ id, date, observation, learners }));
  const assessments = selected.flatMap((item) => item.assessments.map((assessment) => ({ observationId: item.id, ...assessment })));
  const baselineAssessments = selectContext((baselines?.data ?? []).flatMap((row) =>
    list(row.assessment_data).slice(0, 24).map(asRecord).flatMap((item) => {
      const area = safe(item.area, 100);
      const level = safe(item.level, 80);
      return area && level ? [{
        date: row.baseline_date, area, level, source: safe(row.source, 80),
        usesActiveFramework: Boolean(row.framework_version_id && row.framework_version_id === frameworkRow.data?.id),
      }] : [];
    })
  ), topics, (item) => item.area, { bytes: 1300, count: 10 });
  const nextSteps = selected.filter((item) => item.suggestedNextSteps.length)
    .map((item) => ({ observationId: item.id, status: "suggested", steps: item.suggestedNextSteps }));
  const privateCalibration = selected.flatMap((item) => item.privateCalibration ? [{ observationId: item.id, text: item.privateCalibration }] : []);

  const teacherNotes = selectContext((notes?.data ?? []).flatMap((note) => {
    const text = safe(note.note, 900);
    return text ? [{
      id: `teacher-note:${note.id}`, date: note.observed_on, note: text,
      context: safe(note.context, 100), attainmentSignal: safe(note.attainment_signal, 80),
      supportLevel: safe(note.support_level, 80), pattern: safe(note.pattern, 80),
      assessments: savedAssessments(note.framework_matches, safe),
    }] : [];
  }), topics, (item) => item.note, { bytes: 3500, count: 10 });

  const importedContext = selectContext(documents.flatMap((document) => {
    const items = selectContext(document.items.flatMap((item) => {
      const text = safe(item.text, 520);
      return text ? [{ kind: item.kind, text }] : [];
    }), topics, (item) => item.text, { bytes: 1550, count: 8 });
    return items.length ? [{
      ...document, documentType: safe(document.documentType, 100), items,
      frameworkMatches: savedAssessments(document.frameworkMatches, safe),
    }] : [];
  }), topics, (document) => document.items.map((item) => item.text).join(" "), { bytes: 4000, count: 6 });

  const reportHistory = selectContext((history?.data ?? []).flatMap((item) => {
    const text = historicalText(item.report_data, safe);
    return text ? [{ id: item.id, kind: item.report_kind, generatedAt: item.generated_at, status: "generated_draft" as const, excerpt: text.slice(0, 950) }] : [];
  }), topics, (item) => item.excerpt, { bytes: 2300, count: 3 });

  const definition = frameworkRow.data?.definition as FrameworkDefinition | undefined;
  const activeFramework = Array.isArray(definition?.areaDefinitions) ? definition : undefined;
  const activeAreaDefinitions = (activeFramework?.areaDefinitions ?? [])
    .filter(({ name }) => name.trim().toLowerCase() !== "the characteristics of effective teaching and learning");
  const resolveArea = createFrameworkAreaResolver(activeAreaDefinitions);
  const activeLearnerIds = new Set(labels.keys());
  const activeAreaNames = activeAreaDefinitions.map(({ name }) => name.trim()).filter(Boolean);
  const questionEnvironments = classChat ? namedLearningEnvironments(chatSearch) : [];
  function coverageSummary(rows: ObservationRow[] | null) {
    if (!rows) return null;
    const records = (termRequested ? rows : rows.slice(0, coverageLimit)).map((row) => ({
      id: row.id, observation: row.observation,
      learner_ids: list(row.learner_ids).filter((id): id is string => typeof id === "string"),
      framework_matches: list(row.framework_matches).map(asRecord).map((match) => ({
        strand: typeof match.strand === "string" ? match.strand : null,
        statementMatches: list(match.statementMatches).map(asRecord).map((statement) => ({
          statementId: typeof statement.statementId === "string" ? statement.statementId : null,
        })),
      })),
    }));
    const { environments, unidentifiedObservations } = summariseLearningEnvironments(records, activeLearnerIds, resolveArea);
    const learningAreas = summariseLearningAreaCoverage(records, activeLearnerIds, activeAreaNames, resolveArea)
      .sort((first, second) => first.learnersObserved - second.learnersObserved || first.evidenceRecords - second.evidenceRecords);
    return {
      confirmedRecords: records.length,
      sampleCapped: !termRequested && rows.length > coverageLimit,
      unidentifiedEnvironments: unidentifiedObservations,
      environments: environments.map(({ label, evidenceRecords, learnersObserved, learningAreas }) => ({
        label, evidenceRecords, learnersObserved, learningAreas: learningAreas.map((area) => safe(area, 90)),
      })),
      learningAreas: selectContext(learningAreas.map(({ area, ...counts }) => ({ area: safe(area, 90), ...counts })),
        topics, ({ area }) => area, { bytes: 1800, count: 18 }),
    };
  }
  const classroomCoverage = classChat && (!termRequested || termCoverage) ? {
    ...(termCoverage ?? { from: coverageFrom, through: date }),
    signedInEducator: coverageSummary(termRows ? termRows.filter((row) => row.created_by === scope.userId) : ownCoverageRows?.data ?? null),
    sharedClass: coverageSummary(termRows ?? classCoverageRows?.data ?? null),
    environmentIdeas: questionEnvironments.map(({ label, enhancement }) => ({ label, enhancement })),
  } : undefined;
  const development = learner && activeFramework
    ? resolveLearnerDevelopmentContext({ className: learner.class_name, dateOfBirth: learner.date_of_birth, framework: activeFramework, referenceDate: now })
    : null;
  const matchedIds = new Set(assessments.flatMap((match) => match.objectives.map((objective) => objective.id)));
  const objectives = selectContext(
    (activeFramework?.areaDefinitions ?? []).flatMap((area) => area.statements.map((statement) => ({
      id: statement.id, area: safe(area.name, 90), objective: safe(statement.text, 220),
      expectedProgression: (statement.expectedProgression ?? []).filter((stage) => stage.stageId === development?.expectationStage?.id).slice(0, 1),
      progression: (statement.progression ?? []).slice(0, 12).map((level) => ({
        level: level.level, descriptions: level.descriptors.slice(0, 2).map((descriptor) => safe(descriptor, 105)).filter(Boolean),
      })),
    }))).filter((item) => item.objective).sort((a, b) => Number(matchedIds.has(b.id)) - Number(matchedIds.has(a.id))),
    topics, (item) => `${item.area} ${item.objective}`, { bytes: report ? 4000 : 2500, count: 18 },
  );
  const classroomPriorities = selectContext((plans.data ?? []).flatMap((plan) =>
    list(asRecord(plan.document).entries).slice(0, 20).map(asRecord).flatMap((entry) => {
      const objective = safe(entry.objective, 220);
      return objective ? [{ week: plan.week_start, objective, target: safe(entry.target, 150) }] : [];
    })
  ), topics, (item) => `${item.objective} ${item.target}`, { bytes: 1400, count: 8 });
  const preferences = writingMemory && writingAudience
    ? writingGuidance(writingMemory, writingAudience,
        request.task === "report" ? englishVariant(request.languageVariant) : undefined)
    : "";

  const assembled = {
    priorPtc: historicalText(priorPtc?.data?.report_data, safe).slice(0, 5200),
    evidence: { observations, assessments, baselineAssessments, nextSteps },
    privateContext: { privateCalibration, teacherNotes, importedContext },
    background: {
      reportHistory, classroomPriorities,
      curriculum: { framework: safe(activeFramework?.name, 160), objectives },
      expectations: {
        stage: safe(development?.expectationStage?.label, 100),
        schoolMode: safe(settingsRow.data?.expectation_mode, 80),
        assessmentLabels: list(settingsRow.data?.status_labels).slice(0, 12).map((label) => safe(label, 70)).filter(Boolean),
      },
      writingPreference: preferences || undefined,
      writingAudience,
    },
  };
  if (serializedBytes(assembled) > (report ? 44_000 : 16_000)) {
    throw new Error("Learner evidence exceeded the context limit.");
  }
  return {
    ...assembled,
    redact,
    requestedDate,
    activeFramework,
    development,
    learnerId,
    learnerLabel: learnerId ? labels.get(learnerId) ?? null : null,
    classEvidenceCoverage,
    classroomCoverage,
    termCoverageUnavailable: termRequested && !termCoverage,
  };
}


type ContextResult = Awaited<ReturnType<typeof assembleOasisContext>>;
type AssembledContext = Exclude<ContextResult, { clarification: unknown }>;

export function retrieveOasisContext(scope: CurrentWorkspaceContext, request: Exclude<ContextRequest, { task: "chat" }>): Promise<AssembledContext>;
export function retrieveOasisContext(scope: CurrentWorkspaceContext, request: ContextRequest): Promise<ContextResult>;
export function retrieveOasisContext(scope: CurrentWorkspaceContext, request: ContextRequest): Promise<ContextResult> {
  return assembleOasisContext(scope, request);
}
