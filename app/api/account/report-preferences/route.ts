import {
  isReportWritingPreference, recurringSpelling, reportWritingPreference, writingProfile,
} from "@/lib/report-preferences";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const db = await createClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return Response.json({ error: "Please sign in." }, { status: 401 });
  const metadata = data.user.user_metadata;
  const profile = writingProfile(metadata?.oasis_writing_profile);
  let suggestion;
  if (!profile.spelling) {
    const since = metadata?.oasis_writing_learning_since;
    let query = db.from("learner_report_history")
      .select("root:report_data->>revisionRootId,spelling:report_data->>spellingSignal")
      .eq("created_by", data.user.id).in("report_data->>spellingSignal", ["british", "american"]);
    if (typeof since === "string") query = query.gt("generated_at", since);
    const signals = await query.order("generated_at", { ascending: false }).limit(60);
    if (!signals.error) suggestion = recurringSpelling(signals.data ?? []);
  }
  return Response.json({ writing: reportWritingPreference(metadata?.oasis_report_writing_preference), profile, suggestion },
    { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !isReportWritingPreference(body.writing)) {
    return Response.json({ error: "Choose a writing preference." }, { status: 400 });
  }
  const db = await createClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return Response.json({ error: "Please sign in." }, { status: 401 });
  const profile = body.reset ? {} : writingProfile(body.profile ?? data.user.user_metadata?.oasis_writing_profile);
  const writing = body.reset ? "school_default" : body.writing;
  const update = await db.auth.updateUser({ data: {
    oasis_report_writing_preference: writing,
    oasis_writing_profile: profile,
    ...((body.reset || body.dismiss) ? { oasis_writing_learning_since: new Date().toISOString() } : {}),
  } });
  if (update.error) return Response.json({ error: "The writing preference could not be saved." }, { status: 503 });
  return Response.json({ writing, profile });
}
