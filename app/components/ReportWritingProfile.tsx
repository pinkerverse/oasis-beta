"use client";

import { useEffect, useState } from "react";
import {
  reportWritingPreference, writingProfile, WRITING_PROFILE_OPTIONS,
  type ReportWritingPreference, type WritingProfile,
} from "@/lib/report-preferences";

const labels: Record<keyof WritingProfile, string> = {
  spelling: "Spelling", length: "Length", voice: "Language", nextSteps: "Next steps",
};

const fields = Object.keys(labels) as (keyof WritingProfile)[];
const selectClass = "rounded-lg border border-slate-300 bg-white p-2 text-base sm:text-sm";

export default function ReportWritingProfile({ disabled, onSaving }: { disabled: boolean; onSaving: (busy: boolean) => void }) {
  const [writing, setWriting] = useState<ReportWritingPreference>("school_default");
  const [profile, setProfile] = useState<WritingProfile>({});
  const [suggestion, setSuggestion] = useState<WritingProfile["spelling"]>();
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/account/report-preferences", { signal: abort.signal }).then(async (result) => {
      if (!result.ok) throw new Error();
      const data = await result.json();
      if (abort.signal.aborted) return;
      setWriting(reportWritingPreference(data.writing));
      setProfile(writingProfile(data.profile));
      setSuggestion(writingProfile({ spelling: data.suggestion }).spelling);
      setReady(true);
    }).catch(() => { if (!abort.signal.aborted) setStatus("Couldn’t load your writing profile."); });
    return () => abort.abort();
  }, []);

  async function save(action: "save" | "accept" | "dismiss" | "reset") {
    onSaving(true);
    setStatus("");
    try {
      const response = await fetch("/api/account/report-preferences", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          writing, profile: action === "accept" ? { ...profile, spelling: suggestion } : profile,
          reset: action === "reset", dismiss: action === "dismiss",
        }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setWriting(reportWritingPreference(data.writing));
      setProfile(writingProfile(data.profile));
      if (action !== "save" || data.profile?.spelling) setSuggestion(undefined);
      setStatus(action === "reset" ? "Writing profile reset." : action === "dismiss" ? "Suggestion dismissed." : "Writing profile saved.");
    } catch {
      setStatus("Your writing profile could not be saved. Try again.");
    } finally { onSaving(false); }
  }

  return <details className="mt-4 rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
    <summary className="cursor-pointer font-semibold">My writing profile{suggestion ? " · Suggestion available" : ""}</summary>
    <fieldset disabled={!ready || disabled} className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">Tone
        <select className={selectClass} value={writing} onChange={(event) => setWriting(reportWritingPreference(event.target.value))}>
          <option value="school_default">School default</option>
          <option value="concise">Direct and concise</option>
          <option value="warm">Warm and clear</option>
          <option value="formal">Formal</option>
        </select>
      </label>
      {fields.map((field) => <label key={field} className="grid gap-1">{labels[field]}
        <select className={selectClass} value={profile[field] ?? ""}
          onChange={(event) => setProfile(writingProfile({ ...profile, [field]: event.target.value }))}>
          <option value="">School default</option>
          {Object.entries(WRITING_PROFILE_OPTIONS[field]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>)}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button type="button" className="font-semibold underline" onClick={() => void save("save")}>Save preferences</button>
        <button type="button" className="font-semibold underline" onClick={() => void save("reset")}>Reset to school defaults</button>
      </div>
      {suggestion && <div className="space-y-2 rounded-lg bg-cyan-50 p-3 sm:col-span-2">
        <p>Your recent edits consistently use {WRITING_PROFILE_OPTIONS.spelling[suggestion]}. Apply this spelling preference to future drafts where the school format allows it?</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="font-semibold underline" onClick={() => void save("accept")}>Apply suggestion</button>
          <button type="button" className="font-semibold underline" onClick={() => void save("dismiss")}>Dismiss</button>
        </div>
      </div>}
    </fieldset>
    {status && <p className="mt-2 text-sm text-slate-600" role="status">{status}</p>}
  </details>;
}
