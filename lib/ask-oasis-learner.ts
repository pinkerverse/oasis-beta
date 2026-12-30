type RosterLearner = { id: string; initials: string };

type Focus =
  | { kind: "class" }
  | { kind: "learner"; id: string }
  | { kind: "unknown" | "ambiguous"; initials: string }
  | { kind: "multiple" };

const commonWords = new Set(["AI", "AM", "AN", "AS", "AT", "BE", "BY", "DO", "GO", "HE", "IF", "IN", "IS", "IT", "ME", "MY", "NO", "OF", "OH", "OK", "ON", "OR", "PE", "SO", "TA", "TO", "UOI", "UP", "US", "WE"]);
const shortLabel = /^[\p{L}\p{N}]{1,3}$/u;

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

  if (/\b(?:whole class|entire class|across (?:our|the|my) class|class[- ]wide)\b/i.test(trimmed)) return { kind: "class" };
  const fallback = previousId ?? selectedId;
  if (fallback && roster.some(({ id }) => id === fallback)) return { kind: "learner", id: fallback };
  return { kind: "class" };
}
