import "server-only";

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { CurrentWorkspaceContext } from "@/lib/supabase/current-workspace";

export async function getTeacherClassSetup(context: CurrentWorkspaceContext) {
  const [workspaceResult, membershipResult] = await Promise.all([
    supabaseAdmin.from("teacher_workspaces")
      .select("id, name, owner_user_id, onboarding_completed_at")
      .eq("id", context.workspaceId)
      .eq("school_id", context.schoolId)
      .single(),
    supabaseAdmin.from("teacher_workspace_memberships")
      .select("roster_confirmed_at")
      .eq("workspace_id", context.workspaceId)
      .eq("school_id", context.schoolId)
      .eq("user_id", context.userId)
      .single(),
  ]);

  if (workspaceResult.error || membershipResult.error || !workspaceResult.data || !membershipResult.data) return null;

  const { owner_user_id, ...workspace } = workspaceResult.data;
  const shared = owner_user_id !== context.userId;
  return {
    workspace,
    shared,
    completed: Boolean(shared ? membershipResult.data.roster_confirmed_at : workspace.onboarding_completed_at),
  };
}
