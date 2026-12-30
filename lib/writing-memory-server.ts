import { getPtcTemplateForSchool } from "@/lib/asb-ptc";
import { reportWritingPreference, teacherWritingGuidance, writingProfile } from "@/lib/report-preferences";
import { createClient } from "@/lib/supabase/server";
import type { CurrentWorkspaceContext } from "@/lib/supabase/current-workspace";
import { agreedEnglishVariant, effectiveWritingProfile, englishVariant, parseWritingPreferences, schoolCountryEnglish, writingSignalCutoff, type EnglishVariant, type WritingContext, type WritingSignal } from "@/lib/writing-memory";

type Db = Awaited<ReturnType<typeof createClient>>;
type WritingScope = Pick<CurrentWorkspaceContext, "schoolId" | "userId">;

export async function loadWritingMemory(db: Db, scope: WritingScope) {
  const [account, school, schoolSetting, personal, formats] = await Promise.all([
    db.auth.getUser(),
    db.from("schools").select("country").eq("id", scope.schoolId).maybeSingle(),
    db.from("school_writing_settings").select("english_variant").eq("school_id", scope.schoolId).maybeSingle(),
    db.from("teacher_writing_profiles").select("preferences,learning_enabled,learning_since")
      .eq("school_id", scope.schoolId).eq("teacher_id", scope.userId).maybeSingle(),
    db.from("school_report_templates").select("variant:format_profile->>languageVariant")
      .eq("school_id", scope.schoolId).eq("status", "active").limit(12),
  ]);
  const metadata = account.data.user?.id === scope.userId ? account.data.user.user_metadata : undefined;
  const legacyTone = reportWritingPreference(metadata?.oasis_report_writing_preference);
  const legacyProfile = writingProfile(metadata?.oasis_writing_profile);
  const baseline = { ...legacyProfile, ...(legacyTone === "school_default" ? {} : { tone: legacyTone }) };
  const preferences = personal.data ? parseWritingPreferences(personal.data.preferences) : { reports: baseline };
  const schoolMode = englishVariant(schoolSetting.data?.english_variant) ?? "automatic";
  const schoolEnglish = englishVariant(schoolMode)
    ?? (getPtcTemplateForSchool(scope.schoolId) ? "american" : undefined)
    ?? agreedEnglishVariant(formats.data?.map(({ variant }) => variant) ?? [])
    ?? schoolCountryEnglish(school.data?.country);
  return {
    preferences, schoolMode, schoolEnglish,
    learning: personal.data?.learning_enabled !== false,
    since: personal.data?.learning_since ?? metadata?.oasis_writing_learning_since,
    available: !personal.error && !schoolSetting.error,
  };
}

export function writingGuidance(
  memory: Awaited<ReturnType<typeof loadWritingMemory>>, context: Exclude<WritingContext, "general">, required?: EnglishVariant,
) {
  return teacherWritingGuidance({ oasis_writing_profile: effectiveWritingProfile(memory.preferences, context, memory.schoolEnglish, required) });
}

export async function recordWritingSignal(db: Db, scope: WritingScope, draftRoot: string, signal: WritingSignal) {
  const profile = await db.from("teacher_writing_profiles").select("learning_enabled")
    .eq("school_id", scope.schoolId).eq("teacher_id", scope.userId).maybeSingle();
  if (profile.error || profile.data?.learning_enabled === false) return;
  const { error } = await db.from("teacher_writing_signals").upsert({
    school_id: scope.schoolId, teacher_id: scope.userId, draft_root: draftRoot, ...signal,
    observed_at: new Date().toISOString(),
  });
  if (error) {
    console.error("Could not record a writing preference signal.", error.code);
    return;
  }
  await db.from("teacher_writing_signals").delete().eq("school_id", scope.schoolId)
    .eq("teacher_id", scope.userId).lt("observed_at", writingSignalCutoff());
}
