export function normalizeAskCitations(answer: string, returnedSources: number[], sourceCount: number) {
  const isAvailable = (number: number) => Number.isInteger(number) && number >= 1 && number <= sourceCount;
  const numbers = new Set<number>();
  let text = answer.replace(/\[(\d+)\]/g, (_citation, digits: string) => {
    const number = Number(digits);
    if (!isAvailable(number)) return "";
    numbers.add(number);
    return `[${number}]`;
  }).trim();

  // Keep a visible reference when the model provides valid structured sources
  // and omits their markers from the answer itself.
  if (!numbers.size) {
    for (const number of returnedSources) {
      if (isAvailable(number)) numbers.add(number);
    }
    if (numbers.size && text) text += `\n\nSources ${[...numbers].map((number) => `[${number}]`).join(" ")}`;
  }
  return { answer: text, sourceNumbers: [...numbers] };
}
