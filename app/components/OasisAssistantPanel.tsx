"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import DialogCloseButton from "@/app/components/DialogCloseButton";

export type AssistantMode = "chat" | "briefing";

type Source = { id: string; number: number; date: string; text: string };
type Answer = {
  answer: string;
  sources: Source[];
  learner?: { id: string; initials: string } | null;
  needsLearner?: boolean;
};
type Turn = { question: string; response: Answer };

async function requestAssistant(payload: object, signal?: AbortSignal): Promise<Answer> {
  const response = await fetch("/api/ask-oasis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.answer !== "string" || !Array.isArray(result.sources)) {
    throw new Error(result?.error || "Ask OASIS is unavailable. Please try again.");
  }
  return result;
}

function AssistantAnswer({ result, reveal, onProgress, onDone }: {
  result: Answer;
  reveal?: boolean;
  onProgress?: () => void;
  onDone?: () => void;
}) {
  const [visibleEnd, setVisibleEnd] = useState(0);

  useEffect(() => {
    if (!reveal) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wordEnds = Array.from(result.answer.matchAll(/\S+\s*/g), (word) => word.index + word[0].length);
    if (motion.matches || wordEnds.length < 2) {
      const frame = requestAnimationFrame(() => onDone?.());
      return () => cancelAnimationFrame(frame);
    }
    const duration = Math.min(2600, Math.max(240, wordEnds.length * 25));
    const started = performance.now();
    let shown = 0;
    let frame: number;
    function tick(time: number) {
      const count = Math.min(wordEnds.length, 1 + Math.floor(((time - started) / duration) * wordEnds.length));
      if (motion.matches || count >= wordEnds.length) {
        onDone?.();
        return;
      }
      if (count > shown) {
        shown = count;
        setVisibleEnd(wordEnds[count - 1]);
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reveal, result.answer, onDone]);

  useEffect(() => {
    onProgress?.();
  }, [visibleEnd, reveal, onProgress]);

  return (
    <div className="space-y-2 text-sm leading-6 text-slate-700">
      {reveal
        ? <p aria-hidden="true" className="whitespace-pre-wrap break-words">{result.answer.slice(0, visibleEnd)}</p>
        : <p className="whitespace-pre-wrap break-words">{result.answer}</p>}
      {!reveal && result.sources.length > 0 && (
        <details className="rounded-xl bg-slate-50 px-3 py-2">
          <summary className="font-medium text-cyan-800">Confirmed observations ({result.sources.length})</summary>
          <ol className="mt-2 space-y-2">
            {result.sources.map((source) => (
              <li key={source.id}>
                <span className="font-semibold">[{source.number}] {source.date}</span>
                <p className="break-words">{source.text}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

export default function OasisAssistantPanel({
  id, mode, learnerId, onClose,
}: {
  id: string;
  mode: AssistantMode | null;
  learnerId?: string;
  onClose: () => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [revealingTurn, setRevealingTurn] = useState<number | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [chatError, setChatError] = useState("");
  const [briefing, setBriefing] = useState<{ result?: Answer; error?: string }>({});
  const [briefingRetry, setBriefingRetry] = useState(0);
  const chatRequest = useRef<AbortController | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const scrollToLatest = useCallback(() => {
    const thread = threadRef.current;
    if (thread && stickToBottom.current) thread.scrollTop = thread.scrollHeight;
  }, []);
  const finishReveal = useCallback(() => setRevealingTurn(null), []);

  useEffect(() => () => chatRequest.current?.abort(), []);
  useEffect(() => {
    if (mode) panelRef.current?.focus({ preventScroll: true });
  }, [mode]);
  useEffect(() => {
    if (pendingQuestion || turns.length > 0) scrollToLatest();
  }, [turns, pendingQuestion, mode, scrollToLatest]);
  useEffect(() => {
    if (mode !== "briefing") return;
    const request = new AbortController();
    void requestAssistant({ mode }, request.signal).then(
      (result) => { if (!request.signal.aborted) setBriefing({ result }); },
      (error: Error) => { if (!request.signal.aborted) setBriefing({ error: error.message }); },
    );
    return () => request.abort();
  }, [mode, briefingRetry]);

  async function ask(question: string) {
    if (!question || chatRequest.current) return;
    const request = new AbortController();
    chatRequest.current = request;
    stickToBottom.current = true;
    setPendingQuestion(question);
    setDraft("");
    setChatError("");
    try {
      const messages = turns.slice(-3).flatMap((turn) => [
        { role: "user", text: turn.question },
        { role: "assistant", text: turn.response.answer.slice(0, 4500) },
      ]);
      const response = await requestAssistant({
        mode: "chat",
        learnerId: turns.length && !turns.at(-1)?.response.learner ? undefined : learnerId,
        previousLearnerId: turns.at(-1)?.response.learner?.id,
        messages: [...messages, { role: "user", text: question }],
      }, request.signal);
      setRevealingTurn(turns.length);
      setTurns((previous) => [...previous, { question, response }]);
    } catch (error) {
      if (!request.signal.aborted) {
        setDraft(question);
        setChatError(error instanceof Error ? error.message : "Please try again.");
      }
    } finally {
      if (!request.signal.aborted) {
        chatRequest.current = null;
        setPendingQuestion("");
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(draft.trim());
  }

  if (!mode) return null;
  const isBriefing = mode === "briefing";
  const title = isBriefing ? "Weekly Briefing" : "Ask OASIS";
  const activeInitials = turns.at(-1)?.response.learner?.initials;
  const starter = learnerId ? "What does the recent evidence show for this learner?" : "What patterns appear in our recent class observations?";

  return createPortal(
    <section
      key={mode}
      ref={panelRef}
      id={id}
      role="dialog"
      aria-labelledby={`${id}-title`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
      className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-[65] flex max-h-[min(36rem,calc(100dvh-5.5rem-env(safe-area-inset-top)))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl outline-none sm:left-auto sm:right-4 sm:w-[25rem]"
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-gradient-to-r from-cyan-50 via-white to-indigo-50 py-2 pl-4 pr-2">
        {!isBriefing && <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-gradient-to-tr from-blue-900 to-teal-500 text-[#f5fbff]"><span className="size-4 rounded-full border-2 border-current" /></span>}
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="font-bold">{title}</h2>
          <p className="text-xs text-slate-500">{isBriefing ? "Your class · Last seven days" : activeInitials ? `Learner ${activeInitials}` : learnerId && !turns.length ? "Selected learner" : "Your class"}</p>
        </div>
        <DialogCloseButton label={`Close ${title}`} onClose={onClose} />
      </div>

      <div ref={threadRef} onScroll={(event) => {
        const thread = event.currentTarget;
        stickToBottom.current = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48;
      }} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {isBriefing ? (
          briefing.result ? <AssistantAnswer result={briefing.result} /> :
          briefing.error ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-slate-700">{briefing.error}</p>
              <button type="button" className="text-sm font-semibold text-cyan-800 underline" onClick={() => { setBriefing({}); setBriefingRetry((value) => value + 1); }}>Try again</button>
            </div>
          ) : <p role="status" className="text-sm text-slate-500">Preparing your briefing…</p>
        ) : (
          <>
            {!turns.length && !pendingQuestion && (
              <div className="space-y-2">
                <p className="text-sm text-slate-600">Ask about confirmed observations or draft a classroom activity.</p>
                <button type="button" className="rounded-xl border border-slate-200 px-3 py-2 text-left text-sm font-medium text-cyan-800 hover:bg-cyan-50" onClick={() => void ask(starter)}>{starter}</button>
              </div>
            )}
            <div role="log" aria-label="Conversation" className="space-y-4">
              {turns.map(({ question, response }, index) => (
                <div className="space-y-2" key={index}>
                  <p className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-xl bg-cyan-50 px-3 py-2 text-sm text-slate-800">{question}</p>
                  <AssistantAnswer result={response} reveal={revealingTurn === index} onProgress={scrollToLatest} onDone={finishReveal} />
                </div>
              ))}
            </div>
            {pendingQuestion && (
              <div className="space-y-2">
                <p className="ml-auto w-fit max-w-[90%] break-words rounded-xl bg-cyan-50 px-3 py-2 text-sm text-slate-800">{pendingQuestion}</p>
                <p role="status" className="text-sm text-slate-500">Preparing a response…</p>
              </div>
            )}
            {chatError && <p role="alert" className="rounded-xl bg-amber-50 p-2 text-sm text-amber-900">{chatError}</p>}
            {turns.length > 0 && revealingTurn === null && !turns.at(-1)?.response.needsLearner && !pendingQuestion && !chatError && (
              <button type="button" className="text-sm font-semibold text-cyan-800 underline" onClick={() => void ask("Turn that into a short classroom activity.")}>Turn that into an activity</button>
            )}
          </>
        )}
      </div>

      {!isBriefing && (
        <form onSubmit={submit} className="flex shrink-0 gap-2 border-t border-slate-200 p-3">
          <input aria-label="Ask OASIS a question" placeholder="Ask a question…" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={600} readOnly={Boolean(pendingQuestion)} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 sm:text-sm" />
          <button type="submit" disabled={!draft.trim() || Boolean(pendingQuestion)} className="min-h-11 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">Send</button>
        </form>
      )}
    </section>,
    document.body,
  );
}
