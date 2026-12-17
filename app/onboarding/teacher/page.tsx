"use client";

import OasisLoading from "@/app/components/OasisLoading";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import BaselineStep from "../BaselineStep";
import LearnersStep from "../LearnersStep";
import OnboardingProgress from "../OnboardingProgress";
import { getLearnerInitials } from "@/lib/learner-privacy";

type Context = {
  school?: { name?: string };
  framework?: { name?: string; version?: string | null } | null;
  shared: boolean;
  completed: boolean;
  workspace?: { name?: string | null };
};

export default function TeacherOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<"learners" | "baseline">("learners");
  const [context, setContext] = useState<Context | null>(null);
  const [error, setError] = useState("");
  const [roster, setRoster] = useState<string[] | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadContext() {
      try {
        const response = await fetch("/api/team/onboarding", { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Your school invitation could not be loaded.");
        if (cancelled) return;

        if (result.completed) {
          router.replace("/");
          return;
        }

        if (result.shared) {
          const rosterResponse = await fetch("/api/learners", { cache: "no-store" });
          const rosterResult = await rosterResponse.json().catch(() => ({}));
          if (!rosterResponse.ok || !Array.isArray(rosterResult.learners)) {
            throw new Error("The class list could not be loaded.");
          }
          if (cancelled) return;
          setRoster(rosterResult.learners.map(getLearnerInitials));
        }

        setContext(result);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Your class could not be loaded.");
      }
    }

    void loadContext();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function finish() {
    if (finishing) return;
    setFinishing(true);
    setError("");
    try {
      const response = await fetch("/api/team/onboarding", { method: "POST" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "OASIS could not finish your class setup.");

      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OASIS could not finish your class setup.");
    } finally {
      setFinishing(false);
    }
  }

  if (!context && !error) return <OasisLoading page label="Loading class setup…" />;

  return (
    <main className="min-h-screen bg-gradient-to-br from-cyan-50 via-slate-50 to-indigo-100 px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="relative h-16 w-24 shrink-0">
              <Image
                src="/oasis-logo.png"
                alt="OASIS"
                fill
                sizes="96px"
                className="object-contain"
                priority
              />
            </div>
            <div>
              <p className="text-sm font-semibold text-cyan-800">
                Your class workspace
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">
                Welcome to your class
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                You are joining{" "}
                <strong>{context?.school?.name || "your invited school"}</strong>.
                Approved educators can share this class’s learners,
                observations, planning and intelligence while keeping separate
                sign-ins.
              </p>
            </div>
          </div>

          {context && (
            <OnboardingProgress
              step={context.shared || step === "learners" ? 1 : 2}
              total={context.shared ? 1 : 2}
              name={context.shared ? "Confirm your class" : step === "learners" ? "Learners" : "Baseline"}
            />
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                School
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {context?.school?.name || "Loading…"}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Shared framework
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {context?.framework?.name || "Your school’s active framework"}
                {context?.framework?.version
                  ? ` · ${context.framework.version}`
                  : ""}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
          {error && (
            <p className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {!context ? (
            null
          ) : context.shared ? (
            <section>
              <h2 className="text-xl font-bold text-slate-900">Confirm your class</h2>
              <p className="mt-2 text-sm text-slate-600">
                {context.workspace?.name ? `You’re joining ${context.workspace.name}. ` : ""}
                Is this the class you were invited to join?
              </p>
              {roster?.length ? (
                <ul aria-label="Learner initials" className="mt-4 flex flex-wrap gap-2">
                  {roster.map((initials, index) => <li key={index} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm font-semibold text-slate-700">{initials}</li>)}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-slate-600">Your class teacher hasn’t added learners yet. You can still join.</p>
              )}
              <p className="mt-4 text-sm text-slate-500">If this looks wrong, check with the person who invited you.</p>
              <button type="button" disabled={finishing} onClick={() => void finish()} className="mt-5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
                {finishing ? "Confirming…" : "Yes, continue to my class"}
              </button>
            </section>
          ) : step === "learners" ? (
            <LearnersStep
              onBack={() => router.replace("/")}
              onContinue={() => setStep("baseline")}
            />
          ) : (
            <BaselineStep
              onBack={() => setStep("learners")}
              onContinue={() => void finish()}
            />
          )}
        </div>
      </div>
    </main>
  );
}
