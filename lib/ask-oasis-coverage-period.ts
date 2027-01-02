type SchoolTerm = { name: string; start_date: string; end_date: string };

export function requestedCoveragePeriod(question: string) {
  if (/\b(?:last|previous) term\b/i.test(question)) return "previous-term";
  if (/\b(?:this term|(?:current|whole|entire|full) (?:school )?term|term (?:so far|to date))\b/i.test(question)) return "term";
  if (/\b(?:last|past) (?:four|4) weeks\b/i.test(question)) return "recent";
}

export function schoolTermCoverage(terms: SchoolTerm[], today: string, period: "term" | "previous-term") {
  const started = terms.filter(({ start_date, end_date }) => start_date <= today && end_date >= start_date);
  const current = started.find(({ end_date }) => end_date >= today);
  const completed = started.filter(({ end_date }) => end_date < (current?.start_date ?? today))
    .sort((a, b) => b.end_date.localeCompare(a.end_date));
  const term = period === "term" ? current ?? completed[0] : completed[0];
  return term ? {
    label: term.name,
    from: term.start_date,
    through: term.end_date < today ? term.end_date : today,
  } : null;
}
