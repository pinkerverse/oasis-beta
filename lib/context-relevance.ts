const stopWords = new Set(
  "about after again also been before could does from have into just most only over please recent school should some that their them then there these they this those through under want were what when where which while will with would your learner learners class evidence framework report observation observations".split(" "),
);

function searchableWords(text: string) {
  return [...new Set((text.toLowerCase().match(/[a-z][a-z0-9]{3,}/g) ?? [])
    .filter((term) => !stopWords.has(term))
    .map((term) => term.slice(0, 28)))];
}

export function contextTerms(text: string) {
  return searchableWords(text).slice(0, 32);
}

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function mentionedObservationDate(instruction: string, today: string) {
  const match = instruction.toLowerCase().match(/\b(last|this) (sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  const date = new Date(today + "T12:00:00Z");
  if (!match || Number.isNaN(date.getTime())) return;
  const day = weekdays.indexOf(match[2]);
  const elapsed = (date.getUTCDay() - day + 7) % 7;
  if (match[1] === "last") date.setUTCDate(date.getUTCDate() - (elapsed || 7));
  else {
    const mondayOffset = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - mondayOffset + (day + 6) % 7);
  }
  return date.toISOString().slice(0, 10);
}

/** One UTF-8 byte per token is a conservative upper bound for the model tokenizer. */
export function serializedBytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function selectContext<T>(
  candidates: T[],
  sections: string[],
  relevanceText: (item: T) => string,
  { bytes, count, preferred, coverageKeys }: {
    bytes: number;
    count: number;
    preferred?: (item: T) => boolean;
    coverageKeys?: (item: T) => readonly string[];
  },
) {
  const topics = sections.map(contextTerms).filter((terms) => terms.length > 0);
  const ranked = candidates.map((item, index) => {
    const words = new Set(searchableWords(relevanceText(item)));
    const relevance = topics.map((topic) => topic.filter((word) => words.has(word)).length);
    return { item, index, relevance, total: Math.max(0, ...relevance) };
  });
  const result: T[] = [];
  const selected = new Set<number>();
  const covered = new Set<string>();
  let size = 2;
  const take = ({ item, index }: typeof ranked[number]) => {
    if (selected.has(index) || result.length >= count) return;
    const added = serializedBytes(item) + (result.length ? 1 : 0);
    if (size + added > bytes) return;
    selected.add(index);
    result.push(item);
    coverageKeys?.(item).forEach((key) => covered.add(key));
    size += added;
  };

  if (preferred) ranked.filter(({ item }) => preferred(item)).slice(0, 6).forEach(take);

  // Reserve a representative match per report section before filling by relevance.
  if (topics.length > 1) {
    for (const [index] of topics.entries()) {
      const match = ranked.filter((entry) => entry.relevance[index] > 0 && !selected.has(entry.index))
        .sort((a, b) => b.relevance[index] - a.relevance[index] || a.index - b.index)[0];
      if (match) take(match);
    }
  }
  ranked.sort((a, b) => b.total - a.total || a.index - b.index);
  if (coverageKeys) {
    // Give different learners a turn before filling with repeat evidence.
    for (const entry of ranked) {
      if (result.length >= count) break;
      if (coverageKeys(entry.item).some((key) => !covered.has(key))) take(entry);
    }
  }
  ranked.forEach(take);
  return result;
}
