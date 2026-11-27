import { getCurrentWorkspaceContext, isSchoolAdmin } from "@/lib/supabase/current-workspace";
import { createClient } from "@/lib/supabase/server";
import { parseLeuvenInput } from "@/lib/leuven";
import { privacyReviewResponse, reviewPrivacyText } from "@/lib/privacy-guardrails";

const fields = "id, learner_id, observed_at, duration_minutes, wellbeing, involvement, context, note, next_step, created_by";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
function failure(error: { code?: string }) {
  const missing = ["42P01", "PGRST205"].includes(error.code || "");
  return json({ error: missing ? "Leuven observations are not yet enabled for this installation. Please contact your OASIS administrator." : "Leuven observations could not be loaded or saved. Please try again." }, missing ? 503 : 500);
}

export async function GET(request: Request) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return json({ error: "Sign in with a class to use Leuven scales." }, 401);
  const learner = new URL(request.url).searchParams.get("learner") || "";
  if (!uuid.test(learner)) return json({ error: "Choose a learner." }, 400);
  const supabase = await createClient();
  const pageValue = Number(new URL(request.url).searchParams.get("page") || "0");
  const page = Number.isInteger(pageValue) && pageValue >= 0 ? pageValue : 0;
  const { data, error } = await supabase.from("learner_leuven_observations").select(fields)
    .eq("school_id", context.schoolId).eq("workspace_id", context.workspaceId).eq("learner_id", learner)
    .order("observed_at", { ascending: false }).order("id", { ascending: false }).range(page * 20, page * 20 + 20);
  if (error) return failure(error);
  return json({ records: (data || []).slice(0, 20).map(({ created_by, ...record }) => ({ ...record, can_delete: created_by === context.userId || isSchoolAdmin(context.role) })), hasMore: (data || []).length > 20 });
}

export async function POST(request: Request) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return json({ error: "Sign in with a class to use Leuven scales." }, 401);
  let input;
  try { input = parseLeuvenInput(await request.json()); }
  catch (error) { return json({ error: error instanceof Error ? error.message : "Check the observation fields." }, 400); }
  const review = reviewPrivacyText([input.context, input.note, input.next_step].join("\n"));
  if (review.requiresReview) return json(privacyReviewResponse(review), 422);
  const supabase = await createClient();
  const learnerQuery = supabase.from("learners").select("id").eq("id", input.learner_id).eq("school_id", context.schoolId).eq("workspace_id", context.workspaceId).eq("active", true);
  const learner = await learnerQuery.maybeSingle();
  if (learner.error) return failure(learner.error);
  if (!learner.data) return json({ error: "Learner not found in this class." }, 404);
  const { data, error } = await supabase.from("learner_leuven_observations").insert({ ...input, school_id: context.schoolId, workspace_id: context.workspaceId, created_by: context.userId }).select(fields).single();
  if (error) return failure(error);
  const { created_by: author, ...record } = data;
  return json({ record: { ...record, can_delete: author === context.userId } }, 201);
}

export async function DELETE(request: Request) {
  const context = await getCurrentWorkspaceContext();
  if (!context) return json({ error: "Sign in to delete an observation." }, 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !uuid.test(body.id)) return json({ error: "Choose an observation." }, 400);
  const supabase = await createClient();
  let query = supabase.from("learner_leuven_observations").delete().eq("id", body.id).eq("school_id", context.schoolId).eq("workspace_id", context.workspaceId);
  if (!isSchoolAdmin(context.role)) query = query.eq("created_by", context.userId);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) return failure(error);
  return data ? json({ success: true }) : json({ error: "Observation not found or you do not have permission to delete it." }, 404);
}
