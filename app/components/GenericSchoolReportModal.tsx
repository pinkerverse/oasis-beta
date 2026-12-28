"use client";

import ReportDialog, { reportPrimaryAction, reportSecondaryAction } from "@/app/components/ReportDialog";

import ReportWritingProfile from "@/app/components/ReportWritingProfile";
import SchoolReportEditor from "@/app/components/SchoolReportEditor";
import { useState } from "react";

import { genericSchoolReportToPlainText, type GenericSchoolReport } from "@/lib/generic-school-report";
import { getLearnerInitials } from "@/lib/learner-privacy";
import { SCHOOL_REPORT_KIND_LABELS, type SchoolReportKind } from "@/lib/school-report-template";

type Learner = { id: string; firstName?: string | null; lastName?: string | null };
type Props = { learners: Learner[]; initialLearnerIds: string[]; reportKind: SchoolReportKind; onClose: () => void; onOpenFormats: () => void };

export default function GenericSchoolReportModal({ learners, initialLearnerIds, reportKind, onClose, onOpenFormats }: Props) {
  const validInitial = initialLearnerIds.filter((id) => learners.some((learner) => learner.id === id));
  const [selectedIds, setSelectedIds] = useState<string[]>(validInitial.length ? validInitial : learners[0] ? [learners[0].id] : []);
  const [reports, setReports] = useState<GenericSchoolReport[]>([]);
  const [reportIds, setReportIds] = useState<Record<string, string>>({});
  const [activeId, setActiveId] = useState("");
  const [histories, setHistories] = useState<Record<string, { date: string; report: GenericSchoolReport }[]>>({});
  const [editorVersion, setEditorVersion] = useState(0);
  const [job, setJob] = useState<"generating" | "exporting" | "opening" | null>(null);
  const [editingBusy, setEditingBusy] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const busy = job !== null || editingBusy || savingPreferences;
  const [completed, setCompleted] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = reports.find((report) => report.learnerId === activeId) ?? reports[0] ?? null;

  function replaceSelection(next: string[]) {
    if (busy) return;
    setSelectedIds(next); setReports([]); setReportIds({}); setHistories({}); setActiveId(""); setError(""); setNotice("");
  }
  function toggle(id: string) { replaceSelection(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]); }

  async function generate() {
    if (!selectedIds.length || busy) return;
    setJob("generating"); setCompleted(0); setError(""); setNotice("");
    const generated: GenericSchoolReport[] = [];
    const generatedIds: Record<string, string> = {};
    const failures: string[] = [];
    const queue = [...selectedIds];
    let index = 0;
    async function worker() {
      while (index < queue.length) {
        const learnerId = queue[index++];
        try {
          const response = await fetch("/api/school-report-drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ learnerId, reportKind }) });
          const body = await response.json().catch(() => ({}));
          if (!response.ok || !body.report) throw new Error(body.error || "Draft generation failed.");
          generated.push(body.report as GenericSchoolReport);
          if (typeof body.reportId === "string") generatedIds[learnerId] = body.reportId;
        } catch (generationError) {
          const learner = learners.find((item) => item.id === learnerId);
          failures.push(`${learner ? getLearnerInitials(learner) : "Learner"}: ${generationError instanceof Error ? generationError.message : "Draft generation failed."}`);
        } finally { setCompleted((current) => current + 1); }
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, queue.length) }, () => worker()));
    const order = new Map(learners.map((learner, learnerIndex) => [learner.id, learnerIndex]));
    generated.sort((a, b) => (order.get(a.learnerId) ?? 0) - (order.get(b.learnerId) ?? 0));
    setEditorVersion((version) => version + 1);
    setHistories({});
    setReports(generated); setReportIds(generatedIds); setActiveId(generated[0]?.learnerId ?? ""); setJob(null);
    if (failures.length) setError(failures.join(" "));
  }

  async function openLatest() {
    if (busy || selectedIds.length !== 1) return;
    const learnerId = selectedIds[0];
    setJob("opening");
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams({ learnerId, reportKind });
      const response = await fetch("/api/school-report-drafts/edit?" + params);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "The saved draft could not be opened.");
      setReports([data.report]);
      setReportIds({ [learnerId]: data.reportId });
      setHistories({ [learnerId]: data.revisions });
      setActiveId(learnerId);
      setEditorVersion((version) => version + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The saved draft could not be opened.");
    } finally { setJob(null); }
  }

  async function download() {
    if (!reports.length || busy) return;
    setJob("exporting"); setError("");
    try {
      const response = await fetch("/api/school-report-drafts/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reportKind, reports, reportIds }) });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || "The Word document could not be prepared."); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href = url; link.download = `oasis-${reportKind}-reports-${new Date().toISOString().slice(0, 10)}.docx`; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setNotice(`${reports.length} editable Word report${reports.length === 1 ? "" : "s"} downloaded.`);
    } catch (downloadError) { setError(downloadError instanceof Error ? downloadError.message : "The Word document could not be prepared."); }
    finally { setJob(null); }
  }

  async function copy() {
    if (!active) return;
    try { await navigator.clipboard.writeText(genericSchoolReportToPlainText(active)); setNotice(`${active.learnerInitials}'s draft copied.`); }
    catch { setNotice("The draft could not be copied automatically."); }
  }

  return (
    <ReportDialog titleId="generic-school-report-title" title={SCHOOL_REPORT_KIND_LABELS[reportKind]} context="Your school’s active format" closeLabel="Close report generator" onClose={onClose} wide>
    <p className="text-sm text-slate-600">Draft a report in your school’s format from each learner’s saved evidence.</p>
    <ReportWritingProfile disabled={busy} onSaving={setSavingPreferences} />
    <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">Choose learners</h3><p className="mt-1 text-xs text-slate-500">Generate one school-formatted draft per selected learner.</p></div><div className="flex gap-2"><button className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold" onClick={() => replaceSelection(learners.map((learner) => learner.id))}>Select all</button><button className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold" onClick={() => replaceSelection([])}>Clear</button></div></div>
      <div className="mt-4 flex flex-wrap gap-5">{learners.map((learner) => { const selected = selectedIds.includes(learner.id); const label = getLearnerInitials(learner); return <button key={learner.id} type="button" aria-pressed={selected} disabled={busy} onClick={() => toggle(learner.id)} className="flex w-16 flex-col items-center"><span className={`flex h-14 w-14 items-center justify-center rounded-full border-4 bg-slate-300 font-bold text-slate-600 ${selected ? "border-blue-500" : "border-slate-200"}`}>{label}</span><span className={`mt-1 text-xs ${selected ? "font-bold text-blue-700" : "text-slate-600"}`}>{label}</span></button>; })}</div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"><p className="text-sm text-slate-500">{selectedIds.length} of {learners.length} learners selected</p><div className="flex flex-wrap gap-2">
        {selectedIds.length === 1 && <button type="button" className={reportSecondaryAction} disabled={busy} onClick={() => void openLatest()}>{job === "opening" ? "Opening…" : "Open latest draft"}</button>}
        <button className={reportPrimaryAction} disabled={!selectedIds.length || busy} onClick={() => void generate()}>{job === "generating" ? `Generating ${completed} of ${selectedIds.length}…` : `Generate ${selectedIds.length} ${selectedIds.length === 1 ? "draft" : "drafts"}`}</button></div></div>
    </section>
    {job === "generating" && <p role="status" className="mt-4 text-sm text-slate-600">Writing {completed} of {selectedIds.length} drafts…</p>}
    {error && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p>{/not activated|not available/i.test(error) && <button className="mt-3 rounded-xl border border-red-300 bg-white px-4 py-2 font-semibold" onClick={onOpenFormats}>Open School report formats</button>}</div>}
    {notice && <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
    {reports.length > 0 && (
      <section className="mt-6 grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="space-y-2">
          {reports.map((report) => (
            <button key={report.learnerId} className={`w-full rounded-xl border p-3 text-left text-sm font-semibold ${active?.learnerId === report.learnerId ? "border-cyan-600 bg-cyan-50" : "border-slate-200"}`} disabled={busy} onClick={() => setActiveId(report.learnerId)}>
              {report.learnerInitials}
            </button>
          ))}
        </aside>
        {active && (
          <div className="rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold">{active.templateName}</h3>
                <p className="mt-1 text-xs text-slate-500">Learner {active.learnerInitials} · {active.wordCount}{active.wordLimit ? ` of ${active.wordLimit}` : ""} words</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className={reportSecondaryAction} onClick={() => void copy()}>Copy</button>
                <button className={reportPrimaryAction} disabled={busy} onClick={() => void download()}>
                  {job === "exporting" ? "Preparing Word document…" : "Download Word"}
                </button>
              </div>
            </div>
            <SchoolReportEditor key={`${active.learnerId}:${editorVersion}`} report={active} reportId={reportIds[active.learnerId]}
              busy={busy} onBusy={setEditingBusy} onSave={(report, id) => {
                setHistories((current) => ({ ...current, [active.learnerId]: [
                  { date: new Date().toISOString(), report: active }, ...(current[active.learnerId] ?? []).slice(0, 7),
                ] }));
                setReports((current) => current.map((item) => item.learnerId === report.learnerId ? report : item));
                setReportIds((current) => ({ ...current, [report.learnerId]: id }));
              }} />
            {!!histories[active.learnerId]?.length && <details className="mt-5 rounded-xl border border-slate-200 p-3 text-sm">
              <summary className="cursor-pointer font-semibold">Revision history</summary>
              {histories[active.learnerId].map(({ date, report }, index) => <details key={`${date}:${index}`} className="mt-3 border-t border-slate-200 pt-2">
                <summary className="cursor-pointer">{new Date(date).toLocaleString()}</summary>
                <p className="mt-2 whitespace-pre-wrap text-slate-700">{genericSchoolReportToPlainText(report)}</p>
              </details>)}
            </details>}
          </div>
        )}
      </section>
    )}
    {!reports.length && !busy && <div className="mt-6 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Select learners and generate drafts using your school&apos;s approved format.</div>}
    </ReportDialog>
  );
}
