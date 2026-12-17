"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { focusPasswordError } from "@/lib/password-feedback";

export default function AcceptInvitationPage() {
  const router = useRouter();
  const supabase = createClient();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [invalidPasswordField, setInvalidPasswordField] = useState<"password" | "confirmation" | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [schoolName, setSchoolName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [personalMessage, setPersonalMessage] = useState("");
  const [startingRole, setStartingRole] = useState("");
  const [invitationKind, setInvitationKind] = useState<
    "class" | "school-admin" | "school-owner" | "platform-beta"
  >("class");
  const [checkingInvitation, setCheckingInvitation] = useState(true);
  const [invitationAvailable, setInvitationAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadInvitation() {
      try {
        const linkKind = new URLSearchParams(window.location.search).get("kind");
        const [response, platformResponse] = await Promise.all([
          fetch("/api/team/invitations/current", { cache: "no-store" }),
          fetch("/api/platform/invitations/current", { cache: "no-store" }),
        ]);
        const [result, platformResult] = await Promise.all([
          response.json().catch(() => ({})),
          platformResponse.json().catch(() => ({})),
        ]);

        if (
          !cancelled &&
          linkKind !== "beta" &&
          response.ok &&
          typeof result.invitation?.school?.name === "string"
        ) {
          setInvitationAvailable(true);
          setSchoolName(result.invitation.school.name);
          setWorkspaceName(
            typeof result.invitation?.workspace?.name === "string"
              ? result.invitation.workspace.name
              : ""
          );
          setInvitationKind(
            result.invitation.transferOwnership
              ? "school-owner"
              : result.invitation.teachingAccess
                ? "class"
                : "school-admin"
          );
        } else if (
          !cancelled &&
          linkKind !== "school" &&
          platformResponse.ok &&
          typeof platformResult.invitation?.schoolName === "string"
        ) {
          setInvitationAvailable(true);
          const invitedMode = platformResult.invitation.accountMode;
          setInvitationKind("platform-beta");
          setSchoolName(platformResult.invitation.schoolName);
          setName(
            typeof platformResult.invitation.name === "string"
              ? platformResult.invitation.name
              : ""
          );
          setPersonalMessage(
            typeof platformResult.invitation.personalMessage === "string"
              ? platformResult.invitation.personalMessage
              : ""
          );
          setStartingRole(
            invitedMode === "school_admin"
              ? "School leader"
              : invitedMode === "both"
                ? "School leader and teacher"
                : "Teacher"
          );
        }
      } finally {
        if (!cancelled) setCheckingInvitation(false);
      }
    }

    void loadInvitation();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInvalidPasswordField(null);

    if (name.trim().length < 2) {
      setError("Enter your name.");
      return;
    }

    if (password.length < 8) {
      setError("Use at least eight characters for your password.");
      setInvalidPasswordField("password");
      focusPasswordError(passwordRef.current);
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      setInvalidPasswordField("confirmation");
      focusPasswordError(confirmationRef.current);
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
        data: { full_name: name.trim() },
      });

      if (updateError) {
        if (updateError.code === "weak_password" || updateError.code === "same_password") {
          setInvalidPasswordField("password");
          focusPasswordError(passwordRef.current);
        }
        throw updateError;
      }

      if (schoolName && invitationKind !== "platform-beta") {
        const response = await fetch(
          "/api/team/invitations/current",
          { method: "POST" }
        );
        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.error ||
              "OASIS could not connect you to the invited school."
          );
        }

        router.replace(
          result.destination === "school-overview"
            ? "/school-overview"
            : "/onboarding/teacher"
        );
      } else {
        router.replace("/onboarding");
      }
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "OASIS could not finish setting up your invitation."
      );
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-cyan-50 via-slate-50 to-indigo-100 px-5 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-gradient-to-r from-cyan-50 via-white to-indigo-50 px-7 pb-6 pt-7">
          <div className="relative mx-auto h-20 w-32">
            <Image
              src="/oasis-logo.png"
              alt="OASIS"
              fill
              sizes="128px"
              className="object-contain"
              priority
            />
          </div>
        </div>

        <div className="px-7 pb-8 pt-6">
          <p className="text-sm font-semibold text-cyan-800">
            {checkingInvitation
              ? "Checking invitation"
              : invitationAvailable
                ? "Invitation accepted"
                : "Invitation unavailable"}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {checkingInvitation || invitationAvailable
              ? "Welcome to OASIS"
              : "This invitation cannot be used"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {checkingInvitation
              ? "Confirming what your invitation includes…"
              : !invitationAvailable
                ? "It may have expired, been replaced, or been revoked. Ask the person who invited you to send a fresh invitation."
                : schoolName
              ? invitationKind === "platform-beta"
                ? `Add your name and choose a password. You’ll then set up ${schoolName} with your ${startingRole.toLowerCase()} access already prepared.`
                : invitationKind === "class"
                ? `Add your name and choose a password. You are joining ${schoolName} as an educator; your class access will be ready for you.`
                : invitationKind === "school-owner"
                  ? `Add your name and choose a password. You are accepting responsibility for the ${schoolName} OASIS account.`
                  : `Add your name and choose a password. You are joining the ${schoolName} school team.`
              : "Add your name and choose a password, then we’ll guide you through setting up your school and class."}
          </p>

          {invitationAvailable && schoolName && (
            <div className="mt-5 rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-cyan-800">
                {invitationKind === "platform-beta"
                  ? "OASIS beta invitation"
                  : "School invitation"}
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {workspaceName
                  ? `${workspaceName} · ${schoolName}`
                  : schoolName}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {invitationKind === "platform-beta"
                  ? `${startingRole} access is included. You’ll confirm your school details during the next step.`
                  : invitationKind === "class"
                  ? "You will use your own sign-in. If this invitation names an existing class, you will share its learners and evidence with the other educators."
                  : invitationKind === "school-owner"
                    ? "Ownership changes only after you complete this secure acceptance step."
                    : "Your school overview and administration tools will be available without an observation workspace."}
              </p>
              {invitationKind === "platform-beta" && personalMessage && (
                <p className="mt-3 border-t border-cyan-200 pt-3 text-sm leading-6 text-slate-700">
                  {personalMessage}
                </p>
              )}
            </div>
          )}

          {invitationAvailable ? (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="text-sm font-semibold text-slate-700">
                Your name
              </label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="text-sm font-semibold text-slate-700"
              >
                Choose a password
              </label>
              <input
                id="password"
                ref={passwordRef}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                aria-invalid={invalidPasswordField === "password" || undefined}
                aria-describedby={invalidPasswordField === "password" ? "invitation-error" : undefined}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (invalidPasswordField) {
                    setInvalidPasswordField(null);
                    setError("");
                  }
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="text-sm font-semibold text-slate-700"
              >
                Confirm password
              </label>
              <input
                id="confirm-password"
                ref={confirmationRef}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                aria-invalid={invalidPasswordField === "confirmation" || undefined}
                aria-describedby={invalidPasswordField === "confirmation" ? "invitation-error" : undefined}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (invalidPasswordField === "confirmation") {
                    setInvalidPasswordField(null);
                    setError("");
                  }
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              />
            </div>

            {error && (
              <p
                id="invitation-error"
                role="alert"
                className="rounded-xl bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || checkingInvitation}
              className="w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading || checkingInvitation
                ? "Preparing OASIS…"
                : schoolName
                  ? invitationKind === "platform-beta"
                    ? "Continue to school setup"
                    : invitationKind === "class"
                    ? "Continue to OASIS"
                    : "Continue to School Overview"
                  : "Continue to school setup"}
            </button>
          </form>
          ) : !checkingInvitation ? (
            <Link
              href="/login"
              className="mt-6 block w-full rounded-xl bg-slate-900 px-4 py-3 text-center font-semibold text-white"
            >
              Return to OASIS sign in
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}
