"use client";

import { likelyFullNameRanges, privacyReviewMessage, reviewPrivacyText } from "@/lib/privacy-guardrails";

export function focusObservationPrivacyWarning(editorId: string) {
  const warning = document.getElementById(`${editorId}-privacy-warning`);
  warning?.focus({ preventScroll: true });
  warning?.scrollIntoView({ block: "center", behavior: "instant" });
}

export default function ObservationPrivacyWarning({
  editorId,
  text,
  message,
}: {
  editorId: string;
  text: string;
  message?: string;
}) {
  const notice = message || privacyReviewMessage(reviewPrivacyText(text));
  if (!notice) return null;
  const names = [...likelyFullNameRanges(text)];

  return (
    <div
      id={`${editorId}-privacy-warning`}
      role="alert"
      tabIndex={-1}
      className="mt-3 scroll-mt-24 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
    >
      <p className="font-bold">Remove sensitive details before saving</p>
      <p className="mt-1">{notice}</p>
      {names.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-semibold">Select a possible name to edit it in your draft.</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {names.map(({ start, end }) => (
              <button
                key={start}
                type="button"
                onClick={() => {
                  const editor = document.getElementById(editorId);
                  if (editor instanceof HTMLTextAreaElement) {
                    editor.focus();
                    editor.setSelectionRange(start, end);
                  }
                }}
                className="rounded-md border border-amber-300 px-2 py-1 font-semibold hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <mark className="bg-amber-100 text-amber-950">{text.slice(start, end)}</mark>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
