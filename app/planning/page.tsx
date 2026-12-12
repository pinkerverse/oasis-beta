import { redirect } from "next/navigation";
import { getCurrentAccountContext } from "@/lib/supabase/current-workspace";
import { mondayOf } from "@/lib/planning";
import WeeklyPlanner from "./WeeklyPlanner";

export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  const account = await getCurrentAccountContext();
  if (!account) redirect("/login");
  if (!account.workspaceId) redirect("/school-overview");
  const { week } = await searchParams;
  let initialWeek: string | undefined;
  if (typeof week === "string") {
    try { initialWeek = mondayOf(week); } catch { /* Keep the default week for invalid links. */ }
  }
  return <WeeklyPlanner key={`${account.workspaceId}:${initialWeek ?? "default"}`} initialWeek={initialWeek} />;
}
