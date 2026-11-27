// Short OASIS summaries. Full observation guidance remains with CEGO.
export const leuvenScales = {
  wellbeing: [
    "Clear signs of discomfort or distress.",
    "Discomfort is more evident than ease.",
    "A neutral or mixed emotional picture.",
    "The child mostly appears comfortable and content.",
    "Strong signs of enjoyment, confidence and ease.",
  ],
  involvement: [
    "Little observable engagement with the activity.",
    "Engagement comes and goes with frequent breaks.",
    "Activity continues, with limited depth of engagement.",
    "Engagement includes periods of strong concentration.",
    "Deep, sustained engagement through most of the observation.",
  ],
} as const;

export type LeuvenInput = {
  learner_id: string;
  observed_at: string;
  duration_minutes: number;
  wellbeing: number | null;
  involvement: number | null;
  context: string;
  note: string;
  next_step: string;
};

export type LeuvenRecord = LeuvenInput & { id: string; can_delete: boolean };

export function parseLeuvenInput(value: unknown, now = Date.now()): LeuvenInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Complete the observation fields.");
  const body = value as Record<string, unknown>;
  const text = (key: string, max: number, required = true) => {
    const result = typeof body[key] === "string" ? body[key].trim() : "";
    if ((required && !result) || result.length > max) throw new Error(`Check the ${key.replaceAll("_", " ")} field.`);
    return result;
  };
  const learner_id = text("learner_id", 36);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(learner_id)) throw new Error("Choose a learner.");
  const observed_at = text("observed_at", 40);
  const timestamp = Date.parse(observed_at);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(observed_at) || !Number.isFinite(timestamp) || timestamp > now + 60_000 || timestamp < 0 || new Date(timestamp).toISOString() !== observed_at.replace(/(?<=\d{2}:\d{2}:\d{2})Z$/, ".000Z")) throw new Error("Choose a valid observation time, not in the future.");
  const score = (key: string) => {
    const n = body[key];
    if (n === null || n === undefined || n === "") return null;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 5) throw new Error("Ratings must be whole numbers from 1 to 5.");
    return n;
  };
  const wellbeing = score("wellbeing");
  const involvement = score("involvement");
  if (wellbeing === null && involvement === null) throw new Error("Choose at least one rating based on what you observed.");
  const duration_minutes = body.duration_minutes;
  if (typeof duration_minutes !== "number" || !Number.isInteger(duration_minutes) || duration_minutes < 1 || duration_minutes > 120) throw new Error("Enter an observation duration between 1 and 120 minutes.");
  return { learner_id, observed_at: new Date(timestamp).toISOString(), duration_minutes, wellbeing, involvement, context: text("context", 200), note: text("note", 2000), next_step: text("next_step", 1000, false) };
}
