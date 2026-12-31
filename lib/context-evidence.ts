import { reviewPrivacyText } from "./privacy-guardrails.ts";

export function contextEvidenceText(value: unknown, redact: (text: string) => string, limit: number) {
  if (typeof value !== "string") return "";
  const cleaned = redact(value.trim().replace(/\s+/g, " "));
  if (reviewPrivacyText(cleaned).requiresReview) return "";
  return cleaned.length > limit ? cleaned.slice(0, limit - 1).trimEnd() + "…" : cleaned;
}
