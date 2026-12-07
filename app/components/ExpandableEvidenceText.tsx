"use client";

import { useId, useState, type ReactNode } from "react";

/** A verbatim preview; expanding never regenerates content or unmounts controls. */
export default function ExpandableEvidenceText({
  text,
  children,
  expandLabel = "Read full observation",
  previewLength = 240,
}: {
  text: string;
  children?: ReactNode;
  expandLabel?: string;
  previewLength?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const long = text.length > previewLength;
  const cut = long ? text.lastIndexOf(" ", previewLength) : text.length;
  const preview = long ? `${text.slice(0, cut > 0 ? cut : previewLength).trimEnd()}…` : text;
  const canExpand = long || Boolean(children);

  return (
    <div className="min-w-0 break-words">
      <p hidden={expanded && canExpand} className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{preview}</p>
      {canExpand && (
        <>
          <button type="button" aria-expanded={expanded} aria-controls={contentId}
            onClick={() => setExpanded((value) => !value)}
            className="mt-2 rounded-lg py-2 text-left text-xs font-semibold text-cyan-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700">
            {expanded ? "Show less" : expandLabel}
          </button>
          <div id={contentId} hidden={!expanded}>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{text}</p>
            {children}
          </div>
        </>
      )}
    </div>
  );
}
