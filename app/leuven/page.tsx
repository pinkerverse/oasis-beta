"use client";

import OasisLoading from "@/app/components/OasisLoading";

import LeuvenIcon from "@/app/components/LeuvenIcon";
import { useEffect, useState } from "react";
import { useClassAccessRedirect } from "@/app/components/useClassAccessRedirect";
import { getLearnerInitials } from "@/lib/learner-privacy";
import { leuvenScales, type LeuvenRecord } from "@/lib/leuven";

type Learner = { id: string; firstName: string; lastName: string };
const field = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100";
const secondary = "rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const primary = "rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50";

function localNow() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

async function responseData(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "OASIS could not complete this request. Please try again.");
  return body;
}

function LearnerObservations({ learner }: { learner: Learner }) {
  const [observedAt, setObservedAt] = useState(localNow);
  const [duration, setDuration] = useState(2);
  const [wellbeing, setWellbeing] = useState("");
  const [involvement, setInvolvement] = useState("");
  const [context, setContext] = useState("");
  const [note, setNote] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [records, setRecords] = useState<LeuvenRecord[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setHistoryError("");
      try {
        const body = await responseData(await fetch(`/api/leuven?learner=${learner.id}&page=${page}`, { cache: "no-store", signal: controller.signal }));
        if (!controller.signal.aborted) { setRecords(body.records); setHasMore(body.hasMore); }
      } catch (e) {
        if (!controller.signal.aborted) setHistoryError(e instanceof Error ? e.message : "Could not load observations.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [learner.id, page, reload]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await responseData(await fetch("/api/leuven", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ learner_id: learner.id, observed_at: new Date(observedAt).toISOString(), duration_minutes: duration, wellbeing: wellbeing ? Number(wellbeing) : null, involvement: involvement ? Number(involvement) : null, context, note, next_step: nextStep }) }));
      setNotice("Leuven observation saved."); setNote(""); setNextStep(""); setContext(""); setWellbeing(""); setInvolvement(""); setObservedAt(localNow()); setPage(0); setReload((n) => n + 1);
    } catch (e) { setError(e instanceof Error ? e.message : "The observation could not be saved."); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true); setError(""); setNotice("");
    try {
      await responseData(await fetch("/api/leuven", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: deleteId }) }));
      setDeleteId(null); setNotice("Leuven observation deleted."); setPage(0); setReload((n) => n + 1);
    } catch (e) { setError(e instanceof Error ? e.message : "The observation could not be deleted."); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6">
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-bold text-slate-900">Observe {getLearnerInitials(learner)}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">Record a moment in context. Ratings reflect this observation, not a fixed label for the child. Leave a scale unrated when there is not enough evidence.</p>
      <form onSubmit={(event) => void save(event)} className="mt-5">
        <fieldset disabled={busy} className="space-y-5 disabled:opacity-60">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">Observed at<input type="datetime-local" required value={observedAt} onChange={(e) => setObservedAt(e.target.value)} className={field} /></label>
            <label className="text-sm font-semibold text-slate-700">Observation duration (minutes)<input type="number" min={1} max={120} step={1} required value={duration} onChange={(e) => setDuration(e.target.valueAsNumber)} className={field} /></label>
          </div>
          <label className="block text-sm font-semibold text-slate-700">Activity or setting<input required maxLength={200} value={context} onChange={(e) => setContext(e.target.value)} placeholder="For example, building outdoors during free play" className={field} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["wellbeing", "involvement"] as const).map((scale) => <label key={scale} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-800">
              {scale === "wellbeing" ? "Wellbeing" : "Involvement"}
              <select className={field} value={scale === "wellbeing" ? wellbeing : involvement} onChange={(e) => (scale === "wellbeing" ? setWellbeing : setInvolvement)(e.target.value)}>
                <option value="">Not observed / not enough evidence</option>
                {leuvenScales[scale].map((text, i) => <option key={text} value={i + 1}>{i + 1} · {text}</option>)}
              </select>
              <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">{scale === "wellbeing" ? "Notice comfort, expression, ease and enjoyment." : "Notice concentration, persistence and depth of engagement. Quietness alone does not mean low involvement."}</span>
            </label>)}
          </div>
          <label className="block text-sm font-semibold text-slate-700">What did you notice?<textarea required rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Describe the signals you saw and any support or interruptions." className={field} /></label>
          <label className="block text-sm font-semibold text-slate-700">What might help next? <span className="font-normal text-slate-500">Optional</span><textarea rows={2} maxLength={1000} value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="A change to the space, materials, routine or adult support to revisit." className={field} /></label>
          <p className="text-xs leading-5 text-slate-500">Use learner initials. Keep notes factual and free of medical or safeguarding case details. These ratings are separate from framework attainment and report generation.</p>
          <button type="submit" disabled={!wellbeing && !involvement} className={primary}>{busy ? "Saving…" : "Save Leuven observation"}</button>
        </fieldset>
      </form>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    </section>
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-bold text-slate-900">Observation history</h2>
      <p className="mt-2 text-sm text-slate-500">Look across different moments and settings before drawing conclusions.</p>
      {loading ? <p role="status" className="mt-5 text-sm text-slate-500">Loading observations…</p> : historyError ? <div role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{historyError}<button type="button" className={`${secondary} mt-3 block`} onClick={() => setReload((n) => n + 1)}>Try again</button></div> : <>
        {!records.length && <p className="mt-5 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No Leuven observations on this page yet.</p>}
        <div className="mt-5 space-y-4">{records.map((record) => <article key={record.id} className="rounded-2xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-semibold text-slate-900">{new Date(record.observed_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {record.duration_minutes} min</p><div className="flex gap-2 text-xs font-semibold"><span className="rounded-full bg-cyan-50 px-3 py-1.5 text-cyan-800">Wellbeing {record.wellbeing ?? "—"}</span><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-indigo-800">Involvement {record.involvement ?? "—"}</span></div></div>
          <p className="mt-3 text-sm font-semibold text-slate-700">{record.context}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{record.note}</p>
          {record.next_step && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600"><span className="font-semibold">Next step: </span>{record.next_step}</p>}
          {record.can_delete && (deleteId === record.id ? <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm"><p>Delete this Leuven observation? This cannot be undone.</p><div className="mt-3 flex gap-2"><button type="button" disabled={busy} onClick={() => void remove()} className={secondary}>Delete observation</button><button type="button" disabled={busy} onClick={() => setDeleteId(null)} className={secondary}>Cancel</button></div></div> : <button type="button" disabled={busy} onClick={() => setDeleteId(record.id)} className="mt-4 text-xs font-semibold text-slate-500 underline underline-offset-4">Delete</button>)}
        </article>)}</div>
        {(page > 0 || hasMore) && <div className="mt-5 flex items-center gap-3"><button type="button" disabled={page === 0 || busy} onClick={() => { setDeleteId(null); setPage((n) => n - 1); }} className={secondary}>Newer</button><span className="text-xs text-slate-500">Page {page + 1}</span><button type="button" disabled={!hasMore || busy} onClick={() => { setDeleteId(null); setPage((n) => n + 1); }} className={secondary}>Older</button></div>}
      </>}
    </section>
  </div>;
}

export default function LeuvenPage() {
  useClassAccessRedirect();
  const [learners, setLearners] = useState<Learner[]>([]);
  const [selected, setSelected] = useState("");
  const [showScaleInfo, setShowScaleInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError("");
      try {
        const body = await responseData(await fetch("/api/learners", { cache: "no-store", signal: controller.signal }));
        if (!controller.signal.aborted) setLearners(body.learners || []);
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load learners."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [retry]);
  const learner = learners.find((item) => item.id === selected);
  if (loading) return <OasisLoading page label="Loading Leuven scales…" />;
  return <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 px-4 pb-12 sm:px-8">
    <div className="mx-auto max-w-7xl space-y-6 pt-10">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
        <div className="flex items-start gap-4 border-b border-slate-100 bg-gradient-to-r from-cyan-50 via-white to-indigo-50 px-6 py-8 sm:px-8">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white"><LeuvenIcon className="h-7 w-7" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-cyan-700">Wellbeing & involvement · Optional tool</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Leuven scales</h1>
              <button type="button" aria-expanded={showScaleInfo} aria-controls="leuven-scale-info" onClick={() => setShowScaleInfo((open) => !open)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 11v6M12 7h.01" /></svg>
                About the scales
              </button>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">Notice how children experience their day. Record wellbeing and involvement in context, and reflect on what helps them feel at ease and engage deeply.</p>
            <div id="leuven-scale-info" hidden={!showScaleInfo} className="mt-4 max-w-3xl rounded-2xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-600">
              <p className="leading-6">Both use a 1–5 scale. Wellbeing focuses on the child’s emotional experience; involvement focuses on the depth of engagement. These are teacher observations of a particular moment. Interpret signals in the child’s own context, including their ways of communicating and engaging.</p>
              <p className="mt-3 leading-6">The short prompts here summarise the approach. Refer to CEGO’s guidance for observation and scoring: <a className="font-semibold text-cyan-800 underline" href="https://expertisecentrum.cego.be/leuven-scale-for-well-being/?lang=en" target="_blank" rel="noreferrer">wellbeing</a> and <a className="font-semibold text-cyan-800 underline" href="https://expertisecentrum.cego.be/leuven-scale-for-involvement/?lang=en" target="_blank" rel="noreferrer">involvement</a>.</p>
            </div>
          </div>
        </div>
        <div className="p-6 sm:p-8">
          {error ? <div role="alert" className="text-sm text-red-800">{error}<button className={`${secondary} mt-3 block`} onClick={() => setRetry((n) => n + 1)}>Try again</button></div> : learners.length ? <fieldset>
            <legend className="text-lg font-semibold text-slate-900">Choose a learner</legend>
            <p className="mt-1 text-sm text-slate-500">{learners.length} active learners</p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-5">
              {learners.map((item) => <button key={item.id} type="button" aria-pressed={selected === item.id} aria-label={`Observe ${getLearnerInitials(item)}`} onClick={() => setSelected(item.id)} className="group flex w-16 flex-col items-center rounded-xl text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2">
                <span className={`flex h-16 w-16 items-center justify-center rounded-full border-4 bg-slate-300 text-xl font-bold text-slate-600 transition ${selected === item.id ? "border-blue-500" : "border-slate-200 group-hover:border-cyan-300"}`}>{getLearnerInitials(item)}</span>
                <span className="mt-2 block max-w-20 truncate text-sm font-medium text-slate-700">{getLearnerInitials(item)}</span>
              </button>)}
            </div>
          </fieldset> : <p className="text-sm text-slate-500">Add learners in Your Class to begin.</p>}
        </div>
      </section>
      {learner && <LearnerObservations key={learner.id} learner={learner} />}
    </div>
  </main>;
}
