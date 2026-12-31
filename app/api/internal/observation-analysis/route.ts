import { timingSafeEqual } from "node:crypto";
import { runObservationAnalysisJobs } from "@/lib/observation-analysis-worker";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "Observation scheduler is not configured." }, { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const processed = await runObservationAnalysisJobs();
    return Response.json({ processed }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Observation analysis queue could not be drained.");
    return Response.json({ error: "Observation processing is temporarily unavailable." }, { status: 503 });
  }
}
