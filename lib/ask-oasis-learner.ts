type RosterLearner = { id: string; initials: string };

type Focus =
  | { kind: "class" }
  | { kind: "learner"; id: string }
  | { kind: "unknown" | "ambiguous"; initials: string }
  | { kind: "multiple" };

const commonWords = new Set(["AI", "AM", "AN", "AS", "AT", "BE", "BY", "DO", "GO", "HE", "IF", "IN", "IS", "IT", "ME", "MY", "NO", "OF", "OH", "OK", "ON", "OR", "PE", "SO", "TA", "TO", "UOI", "UP", "US", "WE"]);
const shortLabel = /^[\p{L}\p{N}]{1,3}$/u;
const educatorContext = /\b(?:my|our) (?:class|children|learners|observations|evidence|teaching|classroom)\b|\bheat[- ]?map\b/i;
const recordingGap = /\b(?:I|we) (?:have|recorded|logged|captured) (?:not (?:a lot of|many)|few|fewer|only|no) (?:observations|records|evidence)\b/i;
const observationPractice = /\b(?:where|what|when) (?:do|should|could|can) (?:I|we) (?:teach|observe|record|notice|look for)\b|\b(?:find|gather|collect|capture|record|get|look for)\s+(?:(?:some|more|enough|further)\s+)?(?:evidence|observations)\b/i;
const coverageReview = /\b(?:what am I|what are we) missing\b|\b(?:where|which|what)\b[^.!?]*\b(?:coverage|gaps?|thinnest|under[- ]?represented|less evidence|least evidence|fewest observations)\b|\b(?:across|in|for) (?:all|these|those) (?:of )?(?:the )?(?:areas|strands|environments)\b/i;
const learnerFollowUp = /\b(?:he|she|him|her|his|this learner|that learner|this child|that child)\b/i;

export function resolveAssistantLearner(
  question: string,
  roster: RosterLearner[],
  selectedId: string | null,
  previousId: string | null,
): Focus {
  const byInitials = new Map<string, string[]>();
  for (const { id, initials } of roster) {
    if (shortLabel.test(initials)) byInitials.set(initials, [...(byInitials.get(initials) ?? []), id]);
  }
  const labels = new Set<string>();
  const trimmed = question.trim();
  if (/\b(?:whole class|entire class|class[- ]wide|across (?:our|the|my) class|all (?:of )?(?:the |my |our )?(?:children|learners))\b/i.test(trimmed)) {
    return { kind: "class" };
  }
  const individualQuestion = /\b(?:about|for|how is|how has|how does|what did|what has|who is)\s+([\p{L}\p{N}]{2,3})(?:\s+(?:and|or)\s+([\p{L}\p{N}]{2,3}))?(?=\s|[’'?.!,]|$)/giu;
  for (const [, first, second] of trimmed.matchAll(individualQuestion)) {
    for (const token of [first, second]) {
      if (!token) continue;
      const upper = token.toLocaleUpperCase();
      if (commonWords.has(upper)) continue;
      if (byInitials.has(upper) || /^\p{L}{2}$/u.test(token) ||
        (token === upper && /^\p{L}{3}$/u.test(token))) labels.add(upper);
    }
  }

  for (const [token] of trimmed.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (token.length > 1 && token === token.toLocaleUpperCase() && byInitials.has(token) && !commonWords.has(token)) labels.add(token);
  }
  // An initials-only reply, a possessive, or a question ending in the explicit
  // learner reference can disambiguate short and lowercase roster labels.
  const standalone = trimmed.match(/^([\p{L}\p{N}]{1,3})[.?!]?$/u)?.[1];
  const terminal = trimmed.match(/\b(?:about|for|is)\s+([\p{L}\p{N}]{1,3})[.?!]?$/iu)?.[1];
  const possessive = trimmed.match(/^([\p{L}\p{N}]{1,3})[’']s\b/iu)?.[1];
  for (const token of [standalone, terminal, possessive]) {
    if (!token) continue;
    const upper = token.toLocaleUpperCase();
    if (byInitials.has(upper) || (!commonWords.has(upper) &&
      (/^\p{L}{2}$/u.test(token) || (token === upper && /^\p{L}{3}$/u.test(token))))) labels.add(upper);
  }

  if (labels.size > 1) return { kind: "multiple" };
  for (const initials of labels) {
    const matches = byInitials.get(initials) ?? [];
    if (matches.length === 1) return { kind: "learner", id: matches[0] };
    if (selectedId && matches.includes(selectedId)) return { kind: "learner", id: selectedId };
    return { kind: matches.length ? "ambiguous" : "unknown", initials };
  }

  if (educatorContext.test(trimmed) || recordingGap.test(trimmed) || /\bthe (?:children|learners)\b/i.test(trimmed) ||
      ((observationPractice.test(trimmed) || coverageReview.test(trimmed)) && !learnerFollowUp.test(trimmed))) return { kind: "class" };
  const fallback = previousId ?? selectedId;
  if (fallback && roster.some(({ id }) => id === fallback)) return { kind: "learner", id: fallback };
  return { kind: "class" };
}
