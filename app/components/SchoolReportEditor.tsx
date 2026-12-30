"use client";

import { useState } from "react";
import { reportPrimaryAction, reportSecondaryAction } from "@/app/components/ReportDialog";
import { editableSections, reportTextChange, reviseReport, type EditableReport, type ReportTarget, type SectionRevision } from "@/lib/report-revisions";

type Props = {
  report: EditableReport;
  reportId: string;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onSave: (report: EditableReport, id: string) => void;
};

export default function SchoolReportEditor({ report, reportId, busy, onBusy, onSave }: Props) {
  const [editor, setEditor] = useState<{ target: ReportTarget; mode: "ai" | "manual" }>();
  const [selection, setSelection] = useState<ReportTarget>();
  const [instruction, setInstruction] = useState("");
  const [lastRequest, setLastRequest] = useState<{ instruction: string; previous: SectionRevision[] }>();
  const [preview, setPreview] = useState<SectionRevision[]>([]);
  const [undo, setUndo] = useState<{ target: ReportTarget; changes: SectionRevision[] }[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function closeEditor() {
    setEditor(undefined);
    setInstruction("");
    setPreview([]);
    setLastRequest(undefined);
    setError("");
  }

  function openEditor(target: ReportTarget, mode: "ai" | "manual") {
    closeEditor();
    setEditor({ target, mode });
    if (mode === "manual") setPreview(editableSections(report, target));
  }

  async function request(body: object) {
    const result = await fetch("/api/school-report-drafts/edit", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, learnerId: report.learnerId, reportKind: report.reportKind, ...body }),
    });
    const data = await result.json().catch(() => null);
    if (!result.ok) throw new Error(data?.error || "The report edit could not be completed.");
    return data;
  }

  async function suggest(regenerate = false) {
    if (busy || !editor) return;
    const input = regenerate ? lastRequest : { instruction, previous: preview };
    if (!input?.instruction.trim()) return;
    onBusy(true);
    setError("");
    setStatus("Preparing a suggested revision…");
    try {
      const data = await request({ action: "preview", target: editor.target, ...input });
      setPreview(data.changes);
      setLastRequest(input);
      setInstruction("");
      setStatus("Suggested changes are ready to review.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The revision could not be prepared.");
      setStatus("");
    } finally { onBusy(false); }
  }

  async function save(target: ReportTarget, changes: SectionRevision[], action: "save" | "protect" | "undo") {
    if (busy) return;
    const originals = editableSections(report, target);
    onBusy(true);
    setError("");
    try {
      const data = await request({ action: action === "undo" ? "save" : action, target, changes, manual: editor?.mode === "manual" && action === "save",
        approvedInstruction: editor?.mode === "ai" && action === "save" ? lastRequest?.instruction : undefined,
      });
      if (action === "undo") setUndo((current) => current.slice(0, -1));
      if (action === "save") {
        // The replacement may differ in length. Undo restores the saved section verbatim.
        setUndo((current) => [...current, { target: target ? { key: target.key } : null, changes: originals }]);
      }
      if (action === "protect") setUndo([]);
      onSave(data.report, data.reportId);
      closeEditor();
      setSelection(undefined);
      setStatus(action === "undo" ? "Previous wording restored." : action === "protect" ? "Section finalized." : "Revision saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The revision could not be saved.");
    } finally { onBusy(false); }
  }

  const proposed = editor && preview.length ? reviseReport(report, editor.target, preview) : null;

  function controls() {
    if (!editor) return null;
    return (
      <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        {editor.mode === "ai" ? <>
          <label className="block text-sm font-semibold">
            {preview.length ? "Refine this suggestion" : editor.target?.range ? "Edit selected text" : "Describe what to change"}
            <textarea className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-base sm:text-sm"
              rows={2} maxLength={2000} value={instruction} disabled={busy} onChange={(event) => setInstruction(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={reportSecondaryAction} disabled={busy || !instruction.trim()} onClick={() => void suggest()}>
              {preview.length ? "Update suggestion" : "Preview revision"}
            </button>
            {lastRequest && <button type="button" className={reportSecondaryAction} disabled={busy} onClick={() => void suggest(true)}>Regenerate</button>}
          </div>
          {proposed?.sections.filter((section, index) => section.text !== report.sections[index].text ||
            section.bullets.join("\n") !== report.sections[index].bullets.join("\n")).map((section) => {
            const previous = report.sections.find(({ key }) => key === section.key)!;
            const asText = (item: SectionRevision) => [item.text, ...item.bullets.map((bullet) => "• " + bullet)].filter(Boolean).join("\n");
            const diff = reportTextChange(asText(previous), asText(section));
            return <div key={section.key} className="whitespace-pre-wrap rounded-lg bg-white p-3 text-sm">
              <p className="mb-1 font-semibold">{section.heading}</p>
              {diff.prefix}<del className="bg-rose-100 text-rose-900">{diff.removed}</del><ins className="bg-emerald-100 text-emerald-900 no-underline">{diff.added}</ins>{diff.suffix}
            </div>;
          })}
          {proposed && proposed.sections.every((section, index) => section.text === report.sections[index].text &&
            section.bullets.join("\n") === report.sections[index].bullets.join("\n")) &&
            <p className="text-sm text-slate-600">The suggestion kept the wording unchanged.</p>}
        </> : preview.map((section) => {
          const format = report.sections.find(({ key }) => key === section.key)?.format;
          const update = (change: Partial<SectionRevision>) => setPreview([{ ...section, ...change }]);
          return <div key={section.key} className="space-y-2">
            {format !== "bullets" && <label className="block text-sm font-semibold">Paragraph
              <textarea rows={5} maxLength={8000} disabled={busy} value={section.text} onChange={(event) => update({ text: event.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-base font-normal sm:text-sm" />
            </label>}
            {format !== "narrative" && <label className="block text-sm font-semibold">Bullets, one per line
              <textarea rows={4} disabled={busy} value={section.bullets.join("\n")} onChange={(event) => update({ bullets: event.target.value.split("\n").slice(0, 8).map((line) => line.slice(0, 500)) })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-base font-normal sm:text-sm" />
            </label>}
          </div>;
        })}
        <div className="flex flex-wrap gap-2">
          {preview.length > 0 && <button type="button" className={reportPrimaryAction} disabled={busy || !proposed}
            onClick={() => void save(editor.target, preview.map((section) => ({ ...section, bullets: section.bullets.filter((bullet) => bullet.trim()) })), "save")}>
            {editor.mode === "manual" ? "Save edit" : "Accept revision"}
          </button>}
          <button type="button" className={reportSecondaryAction} disabled={busy} onClick={closeEditor}>{preview.length ? "Discard changes" : "Cancel"}</button>
        </div>
      </div>
    );
  }

  const latestUndo = undo.at(-1);
  return <div className="mt-5 space-y-5">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={reportSecondaryAction} disabled={busy || !editableSections(report, null).length} onClick={() => openEditor(null, "ai")}>Revise full report</button>
      {latestUndo && <button type="button" className={reportSecondaryAction} disabled={busy} onClick={() => void save(latestUndo.target, latestUndo.changes, "undo")}>Undo last edit</button>}
    </div>
    {status && <p role="status" className="text-sm text-slate-600">{status}</p>}
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-900">{error}</p>}
    {editor?.target === null && controls()}
    {report.sections.map((section) => {
      const locked = report.lockedSectionKeys?.includes(section.key);
      const range = selection?.key === section.key ? selection.range : undefined;
      return <section key={section.key}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold">{section.heading}</h4>
          {locked ? <span className="text-xs font-medium text-slate-500">Finalized</span> : (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={reportSecondaryAction} disabled={busy}
                aria-label={range ? `Edit selected text in ${section.heading} with AI` : `Revise ${section.heading} with AI`}
                onClick={() => openEditor({ key: section.key, range }, "ai")}>{range ? "AI edit selection" : "AI edit"}</button>
              <button type="button" className={reportSecondaryAction} disabled={busy} onClick={() => openEditor({ key: section.key }, "manual")}>Edit</button>
              <button type="button" className={reportSecondaryAction} disabled={busy || Boolean(editor)}
                onClick={() => { if (window.confirm(`Finalize ${section.heading} and protect its wording from future revisions?`)) void save({ key: section.key }, [], "protect"); }}>Finalize</button>
            </div>
          )}
        </div>
        {section.text && (locked ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{section.text}</p> :
          <textarea aria-label={`${section.heading} text. Select a sentence to edit with AI.`} readOnly rows={Math.min(8, Math.max(2, Math.ceil(section.text.length / 65)))}
            className="mt-2 block w-full resize-y rounded-lg border border-slate-200 bg-white p-2 text-base leading-6 sm:text-sm"
            value={section.text} onSelect={(event) => {
              const { selectionStart: start, selectionEnd: end } = event.currentTarget;
              setSelection(end > start ? { key: section.key, range: { start, end } } : undefined);
            }} />)}
        {section.bullets.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">{section.bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>}
        {editor?.target?.key === section.key && controls()}
      </section>;
    })}
  </div>;
}
