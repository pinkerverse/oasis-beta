"use client";

import type { ReactNode } from "react";
import DialogCloseButton from "@/app/components/DialogCloseButton";
import useModalFocus from "@/app/components/useModalFocus";
import { closeModalOnBackdropPress } from "@/lib/modal-backdrop";

const action = "rounded-xl border px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";
export const reportPrimaryAction = `${action} border-transparent bg-slate-900 text-white hover:bg-slate-700 disabled:hover:bg-slate-900`;
export const reportSecondaryAction = `${action} border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:hover:bg-white`;

export default function ReportDialog({
  titleId,
  title,
  context,
  closeLabel,
  onClose,
  wide = false,
  children,
}: {
  titleId: string;
  title: string;
  context: string;
  closeLabel: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const focusRef = useModalFocus(true, onClose);
  return (
    <div
      onPointerDown={(event) => closeModalOnBackdropPress(event, onClose)}
      className="oasis-modal-backdrop fixed inset-0 z-[70] flex justify-center bg-black/30 p-3 backdrop-blur-sm sm:p-6"
    >
      <section
        ref={focusRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`oasis-modal-surface w-full min-w-0 rounded-3xl bg-white text-slate-900 shadow-2xl ${wide ? "max-w-7xl" : "max-w-6xl"}`}
      >
        <header className="oasis-modal-header flex items-start justify-between gap-3 rounded-t-3xl border-b border-slate-200 bg-white px-5 py-3.5 sm:px-8 sm:py-5">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">{context}</p>
            <h2 id={titleId} className="mt-1 text-xl font-bold text-slate-900 sm:text-3xl">{title}</h2>
          </div>
          <DialogCloseButton label={closeLabel} onClose={onClose} />
        </header>
        <div className="min-w-0 [overflow-wrap:anywhere] p-5 sm:p-8">
          {children}
          <footer className="mt-6 flex justify-end border-t border-slate-200 pt-5">
            <button type="button" className={reportSecondaryAction} onClick={onClose}>Close</button>
          </footer>
        </div>
      </section>
    </div>
  );
}
