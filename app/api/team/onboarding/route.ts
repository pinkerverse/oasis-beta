import { NextResponse } from "next/server";

import { getCurrentWorkspaceContext } from "@/lib/supabase/current-workspace";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getTeacherClassSetup } from "@/lib/teacher-class-setup";

export const dynamic = "force-dynamic";

export async function GET() {
  const context = await getCurrentWorkspaceContext();

  if (!context) {
    return NextResponse.json(
      { error: "You are not linked to a class." },
      { status: 401 }
    );
  }

  const [{ data: school }, { data: assignment }, setup] =
    await Promise.all([
      supabaseAdmin
        .from("schools")
        .select("id, name")
        .eq("id", context.schoolId)
        .single(),
      supabaseAdmin
        .from("school_framework_assignments")
        .select("framework_version_id")
        .eq("school_id", context.schoolId)
        .eq("is_active", true)
        .maybeSingle(),
      getTeacherClassSetup(context),
    ]);

  if (!setup) {
    return NextResponse.json({ error: "Your class setup could not be loaded." }, { status: 500 });
  }

  let framework: { id: string; name: string; version: string | null } | null =
    null;

  if (assignment?.framework_version_id) {
    const { data } = await supabaseAdmin
      .from("framework_versions")
      .select("id, name, version")
      .eq("id", assignment.framework_version_id)
      .maybeSingle();

    framework = data ?? null;
  }

  return NextResponse.json({
    school,
    framework,
    ...setup,
    role: context.role,
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");

  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json(
      { error: "This request could not be verified." },
      { status: 403 }
    );
  }

  const context = await getCurrentWorkspaceContext();

  if (!context) {
    return NextResponse.json(
      { error: "You are not linked to a class." },
      { status: 401 }
    );
  }

  const setup = await getTeacherClassSetup(context);
  if (!setup) {
    return NextResponse.json({ error: "Your class setup could not be loaded." }, { status: 500 });
  }
  if (setup.completed) return NextResponse.json({ success: true });

  const now = new Date().toISOString();
  const { error } = setup.shared
    ? await supabaseAdmin.from("teacher_workspace_memberships")
        .update({ roster_confirmed_at: now })
        .eq("workspace_id", context.workspaceId)
        .eq("school_id", context.schoolId)
        .eq("user_id", context.userId)
        .is("roster_confirmed_at", null)
    : await supabaseAdmin.from("teacher_workspaces")
        .update({ onboarding_completed_at: now, updated_at: now })
        .eq("id", context.workspaceId)
        .eq("school_id", context.schoolId)
        .eq("owner_user_id", context.userId)
        .is("onboarding_completed_at", null);

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
