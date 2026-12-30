import { isReportWritingPreference, writingProfile } from "@/lib/report-preferences";
import { getCurrentAccountContext, isSchoolAdmin } from "@/lib/supabase/current-workspace";
import { createClient } from "@/lib/supabase/server";
import { englishVariant, parseWritingPreferences, writingSignalCutoff, writingSuggestions, type WritingSignal } from "@/lib/writing-memory";
import { loadWritingMemory } from "@/lib/writing-memory-server";

export async function GET() {
  const scope = await getCurrentAccountContext();
  if (!scope) return Response.json({ error: "Sign in to manage your writing preferences." }, { status: 401 });
  const db = await createClient();
  const memory = await loadWritingMemory(db, scope);
  let suggestions: WritingSignal[] = [];
  if (memory.learning && memory.available) {
    let query = db.from("teacher_writing_signals").select("root:draft_root,dimension,preference")
      .eq("school_id", scope.schoolId).eq("teacher_id", scope.userId);
    const cutoff = writingSignalCutoff();
    const since = typeof memory.since === "string" && memory.since > cutoff ? memory.since : cutoff;
    query = query.gt("observed_at", since);
    const signals = await query.order("observed_at", { ascending: false }).limit(100);
    suggestions = writingSuggestions(signals.data as (WritingSignal & { root: string })[] ?? []).filter(
      ({ dimension }) => !memory.preferences.reports?.[dimension] && !memory.preferences.general?.[dimension] &&
        (dimension !== "spelling" || !memory.schoolEnglish),
    );
  }
  return Response.json({
    ...memory, suggestions, canSetSchoolMode: isSchoolAdmin(scope.role),
    writing: memory.preferences.reports?.tone ?? "school_default", profile: memory.preferences.reports ?? {},
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const scope = await getCurrentAccountContext();
  if (!scope) return Response.json({ error: "Sign in to manage your writing preferences." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Choose a writing preference." }, { status: 400 });
  const db = await createClient();
  if (body.action === "school") {
    if (!isSchoolAdmin(scope.role)) return Response.json({ error: "Only a school administrator can set school spelling." }, { status: 403 });
    const schoolMode = body.schoolMode === "automatic" ? "automatic" : englishVariant(body.schoolMode);
    if (!schoolMode) return Response.json({ error: "Choose Automatic, American English or British English." }, { status: 400 });
    const result = await db.from("school_writing_settings").upsert({ school_id: scope.schoolId, english_variant: schoolMode });
    if (result.error) return Response.json({ error: "The school spelling default could not be saved." }, { status: 503 });
    const memory = await loadWritingMemory(db, scope);
    return Response.json({ schoolMode: memory.schoolMode, schoolEnglish: memory.schoolEnglish });
  }

  const memory = await loadWritingMemory(db, scope);
  if (!memory.available) return Response.json({ error: "Writing preferences are temporarily unavailable." }, { status: 503 });
  const reset = body.action === "reset" || body.reset === true;
  const dismiss = body.action === "dismiss" || body.dismiss === true;
  const learning = typeof body.learning === "boolean" ? body.learning : memory.learning;
  const legacyTone = isReportWritingPreference(body.writing) ? body.writing : null;
  const preferences = reset ? {} : body.preferences && typeof body.preferences === "object"
    ? parseWritingPreferences(body.preferences)
    : legacyTone ? { ...memory.preferences, reports: writingProfile({ ...body.profile, tone: legacyTone }) } : memory.preferences;
  const clearSignals = reset || dismiss || learning !== memory.learning;
  const updated = await db.from("teacher_writing_profiles").upsert({
    school_id: scope.schoolId, teacher_id: scope.userId, preferences, learning_enabled: learning,
    learning_since: clearSignals ? new Date().toISOString() : memory.since ?? null,
  });
  if (updated.error) return Response.json({ error: "Writing preferences could not be saved." }, { status: 503 });
  if (clearSignals) {
    const cleanup = await db.from("teacher_writing_signals").delete()
      .eq("school_id", scope.schoolId).eq("teacher_id", scope.userId);
    if (cleanup.error) console.error("Could not clear earlier writing signals.", cleanup.error.code);
  }
  return Response.json({ preferences, learning, writing: preferences.reports?.tone ?? "school_default", profile: preferences.reports ?? {} });
}
