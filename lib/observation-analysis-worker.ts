import "server-only";
import { analyseObservation } from "@/lib/analyse-observation-server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type Job = { observation_id: string; lease_id: string; attempts: number };

async function finish(job: Job, outcome: "complete" | "retry" | "fail", result?: {
  matches: Record<string, unknown>[];
  nextSteps: string[];
  assessmentContext: unknown;
}) {
  const { error } = await supabaseAdmin.rpc("finish_observation_analysis_job", {
    p_observation_id: job.observation_id,
    p_lease_id: job.lease_id,
    p_outcome: outcome,
    ...(result && {
      p_matches: result.matches,
      p_next_steps: result.nextSteps,
      p_assessment_context: result.assessmentContext,
      p_ai_level: result.matches.length === 1 && typeof result.matches[0].suggestedLevel === "string"
        ? result.matches[0].suggestedLevel : "Per-area judgements",
    }),
  });
  if (error) throw new Error("Observation analysis result could not be saved.");
}

async function processJob(job: Job) {
  if (job.attempts > 3) {
    await finish(job, "fail");
    return;
  }

  const result = await supabaseAdmin.from("observations")
    .select("school_id,workspace_id,created_by,observation,observation_date,framework_key,learner_ids,review_status,processing_status")
    .eq("id", job.observation_id).maybeSingle();
  if (result.error) throw new Error("The observation could not be loaded.");
  const row = result.data;
  if (!row || row.review_status !== "needs_review" || row.processing_status !== "processing") return;

  const learnerIds: string[] = Array.isArray(row.learner_ids)
    ? [...new Set(row.learner_ids.filter((id): id is string => typeof id === "string" && Boolean(id)))] : [];
  if (!row.workspace_id || !row.school_id || !row.created_by || !learnerIds.length || !row.observation?.trim()) {
    await finish(job, "fail");
    return;
  }

  const [workspace, school] = await Promise.all([
    supabaseAdmin.from("teacher_workspace_memberships").select("user_id")
      .eq("school_id", row.school_id).eq("workspace_id", row.workspace_id).eq("user_id", row.created_by).maybeSingle(),
    supabaseAdmin.from("school_memberships").select("role")
      .eq("school_id", row.school_id).eq("user_id", row.created_by).maybeSingle(),
  ]);
  if (workspace.error || school.error) throw new Error("Observation processing access could not be verified.");
  if (!workspace.data || !school.data) {
    await finish(job, "fail");
    return;
  }

  const lease = await supabaseAdmin.from("observation_analysis_jobs").select("lease_id")
    .eq("observation_id", job.observation_id).eq("lease_id", job.lease_id).maybeSingle();
  if (lease.error) throw new Error("Observation analysis lease could not be verified.");
  if (!lease.data) return;

  // The lease and source are server-derived. The analyzer uses the actor's
  // current school role and validates every learner before sending content.
  const response = await analyseObservation({
    observation: row.observation,
    observationDate: row.observation_date,
    frameworkKey: row.framework_key,
    learners: learnerIds.map((id) => ({ id, name: "" })),
  }, {
    schoolId: row.school_id,
    workspaceId: row.workspace_id,
    userId: row.created_by,
    role: school.data.role ?? "teacher",
  }, supabaseAdmin);

  if (!response.ok) {
    await finish(job, response.status >= 500 || response.status === 429 ? "retry" : "fail");
    return;
  }
  const body = await response.json();
  const main = Array.isArray(body.learnerAnalyses)
    ? body.learnerAnalyses.find((analysis: { learnerId?: string }) => analysis.learnerId === learnerIds[0])
    : null;
  if (!main) {
    await finish(job, "retry");
    return;
  }
  await finish(job, "complete", {
    matches: Array.isArray(main.frameworkMatches) ? main.frameworkMatches : [],
    nextSteps: Array.isArray(main.nextSteps) ? main.nextSteps : [],
    assessmentContext: body.assessmentContext ?? null,
  });
}

const batchSize = 6;

async function processDueBatch(observationIds?: string[]) {
  const result = await supabaseAdmin.rpc("claim_observation_analysis_jobs", {
    p_observation_ids: observationIds ?? null,
    p_limit: batchSize,
  });
  if (result.error) throw new Error("Pending observation analyses could not be claimed.");
  const jobs = (result.data ?? []) as Job[];
  await Promise.all(jobs.map(async (job) => {
    try {
      await processJob(job);
    } catch {
      // Keep the original observation. A still-valid lease lets the queue
      // reschedule safely, including when the provider times out.
      await finish(job, "retry").catch(() => console.error("Observation analysis lease will expire before retry."));
    }
  }));
  return jobs.length;
}


export async function runObservationAnalysisJobs(observationIds?: string[]) {
  if (observationIds?.length === 0) return 0;
  const started = Date.now();
  const first = await processDueBatch(observationIds);
  if (first < batchSize || Date.now() - started > 28_000) return first;
  return first + await processDueBatch(observationIds);
}
