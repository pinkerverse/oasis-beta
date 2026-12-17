import { NextResponse } from "next/server";

import { getNextOnboardingStep } from "@/lib/onboarding-progress";
import { invitationDestination, pendingInvitation } from "@/lib/invitation-continuation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentSchoolId } from "@/lib/supabase/current-school";
import { getCurrentAccountContext } from "@/lib/supabase/current-workspace";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getTeacherClassSetup } from "@/lib/teacher-class-setup";

export async function GET(request: Request) {
  const classEntry = new URL(request.url).searchParams.get("scope") === "class";
  const accountContext = await getCurrentAccountContext();
  const schoolId = accountContext?.schoolId ?? await getCurrentSchoolId();
  const supabase = await createClient();

  if (!schoolId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.email) {
      try {
        for (const kind of ["school", "beta"] as const) {
          const invitation = await pendingInvitation(kind, null, user.email);
          if (invitation && (!invitation.auth_user_id || invitation.auth_user_id === user.id)) {
            return NextResponse.json({ completed: false, resumePath: invitationDestination(kind) });
          }
        }
      } catch {
        return NextResponse.json({ error: "Your invitation could not be loaded." }, { status: 500 });
      }
    }
    return NextResponse.json({
      completed: false,
      schoolId: null,
      nextStep: -1,
    });
  }

  const classAccess = classEntry
    ? { needsSchoolOverview: accountContext?.isSchoolAdmin === true && !accountContext.hasClass }
    : {};

  // Start the school-wide check while the workspace check is in flight. Shared
  // classes and invited teachers still take their existing onboarding paths.
  const schoolSettings = supabase
    .from("school_assessment_settings")
    .select("onboarding_completed_at")
    .eq("school_id", schoolId)
    .maybeSingle()
    .then(
      (result) => result,
      () => ({ data: null, error: { message: "Onboarding progress could not be loaded." } })
    );

  if (accountContext?.workspaceId) {
    const setup = await getTeacherClassSetup({ ...accountContext, workspaceId: accountContext.workspaceId });
    if (!setup) {
      return NextResponse.json({ error: "Your class setup could not be loaded." }, { status: 500 });
    }
    if (setup.shared) {
      return NextResponse.json({
        completed: setup.completed,
        schoolId,
        resumePath: setup.completed ? null : "/onboarding/teacher",
        ...classAccess,
      });
    }
    if (!setup.completed) {
      const { data: accepted, error } = await supabaseAdmin
        .from("school_invitations")
        .select("id")
        .eq("school_id", schoolId)
        .eq("auth_user_id", accountContext.userId)
        .eq("status", "accepted")
        .is("workspace_id", null)
        .maybeSingle();
      if (error) return NextResponse.json({ error: "Your invitation could not be loaded." }, { status: 500 });
      if (accepted) return NextResponse.json({ completed: false, resumePath: "/onboarding/teacher" });
    }
  }

  const { data, error } = await schoolSettings;

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  if (data?.onboarding_completed_at) {
    return NextResponse.json({
      completed: true,
      schoolId,
      completedAt: data.onboarding_completed_at,
      nextStep: null,
      ...classAccess,
    });
  }

  // My Class only needs the destination. The onboarding page resolves the
  // exact step once it opens.
  if (classEntry) {
    return NextResponse.json({ completed: false, schoolId });
  }

  const [academicYearResult, frameworkResult] = await Promise.all([
    supabase
      .from("school_academic_years")
      .select("id")
      .eq("school_id", schoolId)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("framework_versions")
      .select("id")
      .eq("school_id", schoolId)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  if (academicYearResult.error || frameworkResult.error) {
    return NextResponse.json(
      {
        error:
          academicYearResult.error?.message ||
          frameworkResult.error?.message ||
          "Onboarding progress could not be loaded.",
      },
      { status: 500 }
    );
  }

  let learnerCount = 0;

  if (
    accountContext?.workspaceId &&
    accountContext.accountMode !== "school_admin"
  ) {
    const learnerResult = await supabase
      .from("learners")
      .select("id", { count: "exact", head: true })
      .eq("school_id", schoolId)
      .eq("workspace_id", accountContext.workspaceId)
      .eq("active", true);

    if (learnerResult.error) {
      return NextResponse.json(
        { error: learnerResult.error.message },
        { status: 500 }
      );
    }

    learnerCount = learnerResult.count ?? 0;
  }

  const nextStep = getNextOnboardingStep({
    hasSchool: true,
    hasAcademicYear: Boolean(academicYearResult.data?.id),
    accountMode: accountContext?.accountMode ?? null,
    learnerCount,
    hasActiveFramework: Boolean(frameworkResult.data?.id),
  });

  return NextResponse.json({
    completed: false,
    schoolId,
    completedAt: null,
    nextStep,
  });
}
