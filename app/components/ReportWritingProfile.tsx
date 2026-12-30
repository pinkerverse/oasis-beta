"use client";

import { useEffect, useState } from "react";
import { writingProfile, WRITING_PROFILE_OPTIONS, type WritingProfile } from "@/lib/report-preferences";
import {
  englishVariant, parseWritingPreferences, WRITING_CONTEXTS,
  type EnglishVariant, type WritingContext, type WritingPreferences, type WritingSignal,
} from "@/lib/writing-memory";

const labels: Record<keyof WritingProfile, string> = {
  spelling: "Spelling", length: "Length", voice: "Language", nextSteps: "Next steps",
  tone: "Tone", sentences: "Sentence style", paragraphs: "Paragraph style",
  opening: "Opening", familyAddress: "Addressing families", references: "Learner references",
};
const fields = Object.keys(labels) as (keyof WritingProfile)[];
const selectClass = "w-full rounded-lg border border-slate-300 bg-white p-2 text-base sm:text-sm";

export default function ReportWritingProfile({ disabled = false, onSaving, settings = false }: {
  disabled?: boolean;
  onSaving?: (busy: boolean) => void;
  settings?: boolean;
}) {
  const [context, setContext] = useState<WritingContext>(settings ? "general" : "reports");
  const [preferences, setPreferences] = useState<WritingPreferences>({});
  const [suggestions, setSuggestions] = useState<WritingSignal[]>([]);
  const [learning, setLearning] = useState(true);
  const [schoolMode, setSchoolMode] = useState<"automatic" | EnglishVariant>("automatic");
  const [schoolEnglish, setSchoolEnglish] = useState<EnglishVariant>();
  const [canSetSchoolMode, setCanSetSchoolMode] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const profile = preferences[context] ?? {};

  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/account/report-preferences", { signal: abort.signal }).then(async (result) => {
      if (!result.ok) throw new Error();
      const data = await result.json();
      if (abort.signal.aborted) return;
      if (!data.available) throw new Error();
      setPreferences(parseWritingPreferences(data.preferences));
      setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      setLearning(data.learning !== false);
      setSchoolMode(englishVariant(data.schoolMode) ?? "automatic");
      setSchoolEnglish(englishVariant(data.schoolEnglish));
      setCanSetSchoolMode(data.canSetSchoolMode === true);
      setReady(true);
    }).catch(() => { if (!abort.signal.aborted) setStatus("Couldn’t load your writing preferences."); });
    return () => abort.abort();
  }, []);

  async function save(action: "save" | "accept" | "dismiss" | "reset" | "school", suggestion?: WritingSignal) {
    if (saving) return;
    setSaving(true);
    onSaving?.(true);
    setStatus("");
    const next = suggestion ? { ...preferences, reports: { ...preferences.reports, [suggestion.dimension]: suggestion.preference } } : preferences;
    try {
      const response = await fetch("/api/account/report-preferences", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "school" ? { action, schoolMode } : { action, preferences: next, learning }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Writing preferences could not be saved.");
      if (action === "school") {
        const english = englishVariant(data.schoolEnglish);
        setSchoolEnglish(english);
        if (english) setSuggestions((current) => current.filter(({ dimension }) => dimension !== "spelling"));
      } else {
        const saved = parseWritingPreferences(data.preferences);
        setPreferences(saved);
        setLearning(data.learning !== false);
        setSuggestions((current) => action === "reset" || action === "dismiss" || !data.learning
          ? [] : current.filter(({ dimension }) => !saved.reports?.[dimension] && !saved.general?.[dimension]));
      }
      setStatus(action === "reset" ? "Writing preferences reset." : action === "dismiss" ? "Earlier style suggestions cleared."
        : action === "school" ? "School spelling default saved." : "Writing preferences saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Writing preferences could not be saved. Try again.");
    } finally {
      onSaving?.(false);
      setSaving(false);
    }
  }

  return <details className="mt-4 rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
    <summary className="cursor-pointer font-semibold">My writing preferences{suggestions.length ? " · Suggestions available" : ""}</summary>
    <fieldset disabled={!ready || disabled || saving} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
      {settings && <label className="grid gap-1 sm:col-span-2">Writing for
        <select className={selectClass} value={context} onChange={(event) => setContext(event.target.value as WritingContext)}>
          {Object.entries(WRITING_CONTEXTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {schoolEnglish && <p className="text-slate-600 sm:col-span-2">School spelling default · {WRITING_PROFILE_OPTIONS.spelling[schoolEnglish]}. An approved report format can specify its own spelling.</p>}
      {fields.filter((field) => (field !== "spelling" || !schoolEnglish) &&
        (field !== "familyAddress" || context === "families")).map((field) => <label key={field} className="grid gap-1">{labels[field]}
        <select className={selectClass} value={profile[field] ?? ""}
          onChange={(event) => setPreferences((current) => ({
            ...current, [context]: writingProfile({ ...current[context], [field]: event.target.value }),
          }))}>
          <option value="">{context === "general" ? "OASIS default" : "Use general preference"}</option>
          {Object.entries(WRITING_PROFILE_OPTIONS[field]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>)}
      {settings && <label className="flex items-center gap-2 sm:col-span-2">
        <input type="checkbox" checked={learning} onChange={(event) => setLearning(event.target.checked)} />
        Suggest preferences from approved report edits
      </label>}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button type="button" className="font-semibold underline" onClick={() => void save("save")}>Save preferences</button>
        {settings && <button type="button" className="font-semibold underline" onClick={() => {
          if (window.confirm("Reset your preferences for all writing and clear earlier suggestions?")) void save("reset");
        }}>Reset my preferences</button>}
      </div>
      {learning && suggestions.length > 0 && <div className="space-y-2 rounded-lg bg-cyan-50 p-3 sm:col-span-2">
        <p className="font-medium">Suggested from repeated report edits</p>
        {suggestions.map((signal) => {
          const options: Record<string, string> = WRITING_PROFILE_OPTIONS[signal.dimension];
          return <div key={signal.dimension} className="flex flex-wrap items-center justify-between gap-2">
            <span>{options[signal.preference]}</span>
            <button type="button" className="font-semibold underline" onClick={() => void save("accept", signal)}>Apply to reports</button>
          </div>;
        })}
        <button type="button" className="font-semibold underline" onClick={() => void save("dismiss")}>Dismiss suggestions</button>
      </div>}
      {settings && canSetSchoolMode && <div className="space-y-2 border-t border-slate-200 pt-3 sm:col-span-2">
        <label className="grid gap-1">School spelling default
          <select className={selectClass} value={schoolMode} onChange={(event) => setSchoolMode(englishVariant(event.target.value) ?? "automatic")}>
            <option value="automatic">Automatic</option>
            <option value="american">American English</option>
            <option value="british">British English</option>
          </select>
        </label>
        <p className="text-xs text-slate-600">Automatic uses a known school convention when available.</p>
        <button type="button" className="font-semibold underline" onClick={() => void save("school")}>Save school spelling</button>
      </div>}
    </fieldset>
    {status && <p className="mt-2 text-sm text-slate-600" role="status">{status}</p>}
  </details>;
}
