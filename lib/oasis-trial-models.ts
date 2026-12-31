export const reportingTrialModel = "gpt-5.4";
export const askOasisTrialModel = "gpt-5.4-mini";

export function writingModelOptions(model: string, previousTemperature?: number) {
  if (/^gpt-5\.4(?:-|$)/.test(model)) {
    return { model, reasoning: { effort: "none" as const } };
  }
  if (/^gpt-5(?:[.-]|$)/.test(model) || previousTemperature === undefined) return { model };
  return { model, temperature: previousTemperature };
}
