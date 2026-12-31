import { analyseObservation } from "@/lib/analyse-observation-server";
import { getCurrentWorkspaceContext } from "@/lib/supabase/current-workspace";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const context = await getCurrentWorkspaceContext();
    if (!context) return Response.json(
      { error: "You must be signed in and linked to a school to analyse observations." },
      { status: 401 },
    );
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "Enter an observation to analyse." }, { status: 400 });
    }
    return await analyseObservation(body, context, await createClient(), request);
  } catch {
    return Response.json({ error: "Failed to analyse observation." }, { status: 500 });
  }
}
