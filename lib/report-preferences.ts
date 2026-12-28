export const REPORT_WRITING_GUIDANCE = {
  school_default: "Follow the school’s approved writing guidance.",
  concise: "Prefer short, direct sentences and omit repetition.",
  warm: "Use warm, plain language and specific descriptions of what the learner did.",
  formal: "Use measured professional language and precise descriptions of learning.",
} as const;

export type ReportWritingPreference = keyof typeof REPORT_WRITING_GUIDANCE;

export function isReportWritingPreference(value: unknown): value is ReportWritingPreference {
  return typeof value === "string" && Object.hasOwn(REPORT_WRITING_GUIDANCE, value);
}

export function reportWritingPreference(value: unknown): ReportWritingPreference {
  return isReportWritingPreference(value) ? value : "school_default";
}

export const WRITING_PROFILE_OPTIONS = {
  spelling: { british: "British English", american: "American English" },
  length: { concise: "Concise", detailed: "More detail" },
  voice: { strengths: "Strengths-based", developmental: "Developmental language" },
  nextSteps: { practical: "Concrete suggestions", narrative: "Work into the narrative" },
} as const;

export type WritingProfile = {
  [Field in keyof typeof WRITING_PROFILE_OPTIONS]?: keyof typeof WRITING_PROFILE_OPTIONS[Field];
};

export function writingProfile(value: unknown): WritingProfile {
  if (!value || typeof value !== "object") return {};
  const fields = Object.entries(WRITING_PROFILE_OPTIONS);
  return Object.fromEntries(fields.flatMap(([field, options]) => {
    const choice = (value as Record<string, unknown>)[field];
    return typeof choice === "string" && Object.hasOwn(options, choice) ? [[field, choice]] : [];
  }));
}

export function teacherWritingGuidance(metadata: Record<string, unknown> | undefined) {
  const preference = reportWritingPreference(metadata?.oasis_report_writing_preference);
  const profile = writingProfile(metadata?.oasis_writing_profile);
  return [
    preference === "school_default" ? "" : REPORT_WRITING_GUIDANCE[preference],
    profile.spelling ? `Use ${WRITING_PROFILE_OPTIONS.spelling[profile.spelling]} spelling.` : "",
    profile.length === "concise" ? "Keep paragraphs concise." : profile.length === "detailed" ? "Include concrete detail when the evidence supports it." : "",
    profile.voice === "strengths" ? "Describe strengths first and use strengths-based language." : profile.voice === "developmental" ? "Use precise developmental language where supported." : "",
    profile.nextSteps === "practical" ? "Make next steps practical and specific." : profile.nextSteps === "narrative" ? "Integrate next steps naturally into narrative sections." : "",
  ].filter(Boolean).join(" ");
}

const spellingPairs = [
  ["colour", "color"], ["favourite", "favorite"], ["recognise", "recognize"],
  ["behaviour", "behavior"], ["organise", "organize"], ["centre", "center"],
] as const;

export function spellingRevision(before: string, after: string): WritingProfile["spelling"] {
  // Only count replacements where swapping spelling explains the entire manual edit.
  const input = before.toLowerCase();
  const output = after.toLowerCase();
  if (input === output) return;
  const british = spellingPairs.reduce((text, [local, other]) => text.replace(new RegExp(`\\b${other}\\b`, "g"), local), input);
  const american = spellingPairs.reduce((text, [local, other]) => text.replace(new RegExp(`\\b${local}\\b`, "g"), other), input);
  if (british === output) return "british";
  if (american === output) return "american";
}

export function recurringSpelling(signals: { root: string; spelling: string }[]): WritingProfile["spelling"] {
  // Input is newest first, so a later correction on the same report supersedes its older signal.
  const roots = new Map<string, string>();
  for (const signal of signals) if (signal.root && !roots.has(signal.root)) roots.set(signal.root, signal.spelling);
  const values = [...roots.values()];
  for (const spelling of ["british", "american"] as const) {
    const agreeing = values.filter((value) => value === spelling).length;
    if (agreeing >= 3 && agreeing / values.length >= 0.8) return spelling;
  }
}
