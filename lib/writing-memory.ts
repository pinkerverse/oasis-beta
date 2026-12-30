import { spellingRevision, writingProfile, type WritingProfile } from "./report-preferences.ts";

export const WRITING_CONTEXTS = {
  general: "All writing",
  reports: "Reports and conferences",
  observations: "Observations and documentation",
  families: "Parent communication",
  professional: "Professional writing and reflections",
} as const;

export type WritingContext = keyof typeof WRITING_CONTEXTS;
export type WritingPreferences = Partial<Record<WritingContext, WritingProfile>>;
export type EnglishVariant = NonNullable<WritingProfile["spelling"]>;

export const WRITING_QUALITY = "Produce polished, clear and precise writing. Improve grammar, clarity, flow and specificity. Use natural, audience-appropriate language and cut filler and repetition. Protect verified evidence, educational accuracy, privacy, and approved school requirements. Apply personal style only when it preserves those requirements and improves the writing. Retain the teacher's intent, factual meaning, quoted wording and the degree of support or uncertainty.";

export function englishVariant(value: unknown): EnglishVariant | undefined {
  return value === "american" || value === "british" ? value : undefined;
}

export function schoolCountryEnglish(country: string | null | undefined): EnglishVariant | undefined {
  const normalized = country?.trim().toLowerCase().replace(/\./g, "");
  if (normalized && ["us", "usa", "united states", "united states of america"].includes(normalized)) return "american";
  if (normalized && ["uk", "gb", "gbr", "united kingdom", "great britain", "england", "scotland", "wales", "northern ireland"].includes(normalized)) return "british";
}

export function agreedEnglishVariant(variants: unknown[]): EnglishVariant | undefined {
  const choices = [...new Set(variants.map(englishVariant).filter((choice) => choice !== undefined))];
  return choices.length === 1 ? choices[0] : undefined;
}

export function writingSignalCutoff(now = Date.now()) {
  return new Date(now - 180 * 24 * 60 * 60 * 1000).toISOString();
}

export function parseWritingPreferences(value: unknown): WritingPreferences {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.keys(WRITING_CONTEXTS).flatMap((key) => {
    const profile = writingProfile((value as Record<string, unknown>)[key]);
    return Object.keys(profile).length ? [[key, profile]] : [];
  }));
}

export function effectiveWritingProfile(
  preferences: WritingPreferences, context: Exclude<WritingContext, "general">, school?: EnglishVariant, template?: EnglishVariant,
): WritingProfile {
  const profile = { ...preferences.general, ...preferences[context] };
  if (context !== "families") delete profile.familyAddress;
  return { ...profile, spelling: template ?? school ?? profile.spelling };
}

export function requestedWritingContext(question: string): Exclude<WritingContext, "general"> | undefined {
  if (!/\b(?:write|draft|compose|rephrase|wording|rewrite|phrase|reflect|revise|polish|edit)\b/i.test(question)) return;
  if (/\b(?:parents?|famil(?:y|ies)|caregivers?|guardians?)\b/i.test(question)) return "families";
  if (/\b(?:reports?|conferences?|ptc)\b/i.test(question)) return "reports";
  if (/\b(?:observations?|documentation|learning stor(?:y|ies))\b/i.test(question)) return "observations";
  return "professional";
}

const STYLE_SIGNALS = [
  ["spelling", "american", /^(?:use|switch to) american english(?: spelling)?$/i],
  ["spelling", "british", /^(?:use|switch to) british english(?: spelling)?$/i],
  ["tone", "warm", /^make (?:it|this|the (?:wording|tone)) (?:sound )?warmer(?: and (?:more )?(?:natural|personal))?$/i],
  ["tone", "formal", /^make (?:it|this|the (?:wording|tone)) (?:sound )?more formal$/i],
  ["length", "concise", /^(?:make (?:it|this) (?:shorter|more concise)|be more concise)$/i],
  ["length", "detailed", /^make (?:it|this) more detailed$/i],
  ["sentences", "short", /^(?:use shorter sentences|shorten the sentences)$/i],
  ["opening", "direct", /^(?:(?:remove|skip|cut) (?:the )?generic (?:opening|introduction)|start with (?:specific )?evidence)$/i],
] as const;

export type WritingSignal = { dimension: typeof STYLE_SIGNALS[number][0]; preference: string };

export function approvedWritingSignal(instruction: string): WritingSignal | undefined {
  const normalized = instruction.trim().replace(/^please\s+/i, "").replace(/[.!]$/, "").trim();
  const match = STYLE_SIGNALS.find(([, , pattern]) => pattern.test(normalized));
  return match ? { dimension: match[0], preference: match[1] } : undefined;
}

export function manualWritingSignal(before: string, after: string): WritingSignal | undefined {
  const spelling = spellingRevision(before, after);
  if (spelling) return { dimension: "spelling", preference: spelling };
  const generic = /^(?:(?:[\p{Lu}]{1,3}|The learner|They) (?:had a great week|has had a great week|continues to make good progress|has made good progress))\.\s+/u;
  if (generic.test(before) && before.replace(generic, "").trim() === after.trim()) {
    return { dimension: "opening", preference: "direct" };
  }
}

export function writingSuggestions(signals: (WritingSignal & { root: string })[]): WritingSignal[] {
  const dimensions = new Map<WritingSignal["dimension"], Map<string, string>>();
  for (const { root, dimension, preference } of signals) {
    const values = dimensions.get(dimension) ?? new Map<string, string>();
    if (!values.has(root)) values.set(root, preference);
    dimensions.set(dimension, values);
  }
  const suggestions: WritingSignal[] = [];
  for (const [dimension, roots] of dimensions) {
    const values = [...roots.values()];
    for (const preference of new Set(values)) {
      const count = values.filter((value) => value === preference).length;
      if (count >= 3 && count / values.length >= 0.8 && writingProfile({ [dimension]: preference })[dimension]) {
        suggestions.push({ dimension, preference });
      }
    }
  }
  return suggestions;
}
