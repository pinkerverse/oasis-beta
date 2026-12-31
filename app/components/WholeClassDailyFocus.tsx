"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import OasisLoading from "@/app/components/OasisLoading";
import type { FocusFollowUp } from "@/lib/focus-follow-ups";
import type { WholeClassFocus } from "@/lib/whole-class-focus";

type LoadResult = { date: string; focus: WholeClassFocus | null; followUps?: FocusFollowUp[]; failed?: boolean };

export default function WholeClassDailyFocus({
  date,
  children,
}: {
  date: string;
  children: (focus: WholeClassFocus) => ReactNode;
}) {
  const [result, setResult] = useState<LoadResult | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const refresh = () => setRetry((attempt) => attempt + 1);
    window.addEventListener("oasis:weekly-plan-saved", refresh);
    return () => window.removeEventListener("oasis:weekly-plan-saved", refresh);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/class-actions/context?wholeClassDate=${encodeURIComponent(date)}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("Whole-class Daily Focus could not be loaded.");
      const data = await response.json() as { wholeClassFocus: WholeClassFocus | null; followUps?: FocusFollowUp[] };
      if (!controller.signal.aborted) setResult({ date, focus: data.wholeClassFocus, followUps: data.followUps });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ date, focus: null, failed: true });
    });
    return () => controller.abort();
  }, [date, retry]);

  const current = result?.date === date ? result : null;
  const focus = current?.focus;
  return (
    <section className="mt-5 overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-cyan-50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">Whole-class daily focus</span>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">3–5 minutes</span>
      </div>
      {!current ? (
        <OasisLoading compact label="Loading the whole-class activity…" />
      ) : current.failed ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-700">
          <p role="alert">Whole-class Daily Focus couldn’t load.</p>
          <button type="button" className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold" onClick={() => { setResult(null); setRetry((attempt) => attempt + 1); }}>Try again</button>
        </div>
      ) : !focus ? (
        <p className="mt-3 text-sm text-slate-600">There’s no matching short activity for this class’s framework on this day. Add an activity to the day plan to bring it into Focus.</p>
      ) : (
        <>
          <div className="mt-3 rounded-2xl bg-white/70 px-4 py-3 [overflow-wrap:anywhere]">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Framework connection</p>
            <p className="mt-1 text-sm font-semibold text-slate-800">{focus.area} · {focus.objective}</p>
            {focus.plan && (
              <Link href={`/planning?week=${focus.plan.week}`} className="mt-1 inline-block text-xs font-semibold text-indigo-700 underline underline-offset-2">
                {focus.plan.usesActivity ? "From your saved day plan" : "Objective from your saved day plan"}
              </Link>
            )}
          </div>

          <div className="mt-3 rounded-2xl border border-white bg-white p-4 shadow-sm [overflow-wrap:anywhere] sm:p-5">
            <h3 className="text-lg font-bold text-slate-900">{focus.activity.title}</h3>
            <p className="mt-1.5 whitespace-pre-line text-sm leading-5 text-slate-700"><span className="font-bold text-indigo-700">Learning outcome </span>{focus.activity.learningAim}</p>
            <div className="mt-3 rounded-xl bg-indigo-50 px-3 py-2.5">
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">You need</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-5 text-slate-700">{focus.activity.materials}</p>
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">What to do</p>
            <ol className="mt-2 space-y-2">
              {focus.activity.steps.map((step, index) => (
                <li key={index} className="flex gap-3 text-sm leading-5 text-slate-700">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700">{index + 1}</span>
                  <span className="whitespace-pre-line">{step}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">You could ask</p>
                {focus.activity.questions.map((question, index) => <p key={index} className="mt-2 text-sm leading-5 text-slate-800">{question}</p>)}
              </div>
              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-blue-700">What to notice</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-5 text-slate-700">{focus.activity.notice}</p>
              </div>
            </div>
          </div>

          {focus.relatedLearners.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-cyan-50 px-4 py-3">
              <span className="text-xs font-bold uppercase tracking-wide text-cyan-800">Notice particularly</span>
              {focus.relatedLearners.map((learner) => <span key={learner.id} className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-800">{learner.name}</span>)}
            </div>
          )}
          <details className="mt-3 rounded-2xl border border-slate-200 bg-white/70 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">Support and stretch</summary>
            <div className="mt-3 grid gap-3 [overflow-wrap:anywhere] sm:grid-cols-2">
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Support</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-5 text-slate-700">{focus.activity.support}</p>
              </div>
              <div className="rounded-xl bg-purple-50 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-purple-800">Stretch</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-5 text-slate-700">{focus.activity.stretch}</p>
              </div>
            </div>
          </details>
          <details className="mt-2 px-1 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-slate-500">Why OASIS chose this</summary>
            <p className="mt-2 rounded-xl bg-white/80 p-3 text-xs leading-5 text-slate-600">{focus.reason}</p>
          </details>
          {children(focus)}
        </>
      )}
      {!!current?.followUps?.length && (
        <div className="mt-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800">Next steps to revisit</h3>
          {current.followUps.map((item) => (
            <article key={item.observationId} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2.5 [overflow-wrap:anywhere]">
              <p className="text-xs font-semibold text-slate-600">{item.learnerInitials} · {item.objective}</p>
              <p className="mt-1 text-sm leading-5 text-slate-800">{item.suggestion}</p>
              <details className="mt-1.5 text-xs text-slate-600">
                <summary className="cursor-pointer font-medium">Why this came up</summary>
                <p className="mt-1">{item.reason}</p>
                <blockquote className="mt-1 border-l-2 border-slate-200 pl-2">
                  <time dateTime={item.observedOn}>{item.observedOn}</time>
                  <p className="mt-0.5">{item.evidence}</p>
                </blockquote>
              </details>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
