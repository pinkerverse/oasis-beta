"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import DialogCloseButton from "@/app/components/DialogCloseButton";
import OasisLoading from "@/app/components/OasisLoading";
import TeacherNoteModal from "@/app/components/TeacherNoteModal";
import useModalFocus from "@/app/components/useModalFocus";
import VoiceDictation from "@/app/components/VoiceDictation";
import ObservationPrivacyWarning, { focusObservationPrivacyWarning } from "@/app/components/ObservationPrivacyWarning";
import WholeClassDailyFocus from "@/app/components/WholeClassDailyFocus";
import { dailyFocusDates } from "@/lib/daily-focus-dates";
import { appendDictationText } from "@/lib/dictation";
import { createFallbackFocusGuidance } from "@/lib/focus-guidance";
import {
  getLearnerInitials,
  replaceLearnerNamesWithInitials,
} from "@/lib/learner-privacy";
import { closeModalOnBackdropPress } from "@/lib/modal-backdrop";
import {
  privacyReviewMessage,
  reviewPrivacyText,
} from "@/lib/privacy-guardrails";

export type ClassActionPanel = "observation" | "teacher-note" | "focus";

type Learner = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  dateOfBirth?: string | null;
};

type FocusItem = {
  guidanceId: string;
  learnerId: string;
  learnerName: string;
  kind: "Observe" | "Support" | "Stretch";
  area: string;
  reason: string;
  frameworkStatementId: string | null;
  frameworkStatement: string;
  developmentalLevel: number | null;
  progressionLabel: string | null;
  readinessLabel: string;
  lookFor: string;
  prompt: string | null;
  weeklyObservationCount: number;
};

type ClassActionContext = {
  learners: Learner[];
  frameworkKey: string;
  weeklyTarget: number;
  weeklyCounts: Record<string, number>;
  focusItems: FocusItem[];
  focusDate?: string;
};

type Props = {
  panel: ClassActionPanel | null;
  selectedLearnerIds?: string[];
  onClose: () => void;
  onObservationSaved?: () => void | Promise<void>;
};

let cachedContext: ClassActionContext | null = null;
let contextRequest: Promise<ClassActionContext> | null = null;

async function loadContext(force = false) {
  if (!force && cachedContext) return cachedContext;
  if (!force && contextRequest) return contextRequest;

  contextRequest = fetch("/api/class-actions/context", { cache: "no-store" })
    .then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "Classroom actions could not be loaded.");
      }
      cachedContext = result as ClassActionContext;
      return cachedContext;
    })
    .finally(() => {
      contextRequest = null;
    });

  return contextRequest;
}

async function loadFocusContext(date: string, signal?: AbortSignal) {
  const response = await fetch(`/api/class-actions/context?focusDate=${encodeURIComponent(date)}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Learner priorities could not be loaded.");
  return await response.json() as ClassActionContext;
}

async function loadCaptureRoster(signal: AbortSignal): Promise<Learner[]> {
  const response = await fetch("/api/learners", { cache: "no-store", signal });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Learners could not be loaded.");
  return Array.isArray(result.learners) ? result.learners : [];
}

function todayInputValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function ModalShell({
  children,
  description,
  onClose,
  panel,
  title,
}: {
  children: React.ReactNode;
  description: string;
  onClose: () => void;
  panel: ClassActionPanel;
  title: string;
}) {
  return (
    <div
      onPointerDown={(event) => closeModalOnBackdropPress(event, onClose)}
      className="oasis-modal-backdrop fixed inset-0 z-[80] flex justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-header-panel={panel}
        className="oasis-modal-surface w-full max-w-5xl rounded-3xl bg-white shadow-2xl"
      >
        <div className="oasis-modal-header sticky top-0 z-20 flex items-start justify-between gap-4 rounded-t-3xl border-b border-slate-200 bg-white px-5 py-5 sm:px-7">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{title}</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
              {description}
            </p>
          </div>
          <DialogCloseButton label={`Close ${title}`} onClose={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}

function ContextMessage({
  error,
  onClose,
  panel,
  retry,
}: {
  error: string;
  onClose: () => void;
  panel: ClassActionPanel;
  retry: () => void;
}) {
  return (
    <ModalShell
      title="Classroom action"
      description="The window is ready, but its class information could not be loaded."
      onClose={onClose}
      panel={panel}
    >
      <div className="p-6 sm:p-8">
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={retry}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function LoadingModal({ panel, onClose }: { panel: ClassActionPanel; onClose: () => void }) {
  const copy =
    panel === "observation"
      ? ["Add Observation", "Capture a learning moment using learner initials only.", "Loading Add Observation…"]
      : panel === "teacher-note"
        ? ["Teacher Note", "Record a private developmental note.", "Loading Teacher Note…"]
        : [
            "Today’s Focus",
            "See the next useful opportunities suggested by saved class evidence.",
            "Loading Today’s Focus…",
          ];

  return (
    <ModalShell title={copy[0]} description={copy[1]} onClose={onClose} panel={panel}>
      <OasisLoading label={copy[2]} />
    </ModalShell>
  );
}

function ObservationModal({
  learners,
  frameworkKey,
  initialLearnerIds,
  onClose,
  onSaved,
}: {
  learners: Learner[];
  frameworkKey?: string;
  initialLearnerIds: string[];
  onClose: () => void;
  onSaved?: () => void | Promise<void>;
}) {
  const validInitialLearners = initialLearnerIds.filter((id) =>
    learners.some((learner) => learner.id === id)
  );
  const [selectedLearners, setSelectedLearners] = useState(validInitialLearners);
  const [observationDate, setObservationDate] = useState(todayInputValue);
  const [observation, setObservation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [privacyError, setPrivacyError] = useState("");

  function toggleLearner(id: string) {
    setSelectedLearners((current) =>
      current.includes(id)
        ? current.filter((learnerId) => learnerId !== id)
        : [...current, id]
    );
  }

  async function analyseSavedObservations(
    savedObservations: Array<{ id?: string; learner_ids?: string[]; framework_key?: string }>,
    safeObservation: string
  ) {
    try {
      const response = await fetch("/api/analyse-observation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observation: safeObservation,
          observationDate,
          frameworkKey: savedObservations[0]?.framework_key ?? frameworkKey,
          learners: selectedLearners.map((id) => {
            const learner = learners.find((item) => item.id === id);
            return {
              id,
              name: learner ? getLearnerInitials(learner) : id,
              dateOfBirth: learner?.dateOfBirth || null,
            };
          }),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error("Background analysis failed.");

      await Promise.all(
        savedObservations.map(async (savedObservation) => {
          if (!savedObservation.id) return;
          const learnerId = savedObservation.learner_ids?.[0];
          const learnerAnalysis = Array.isArray(result.learnerAnalyses)
            ? result.learnerAnalyses.find(
                (entry: { learnerId?: string }) => entry.learnerId === learnerId
              )
            : null;
          const frameworkMatches = Array.isArray(learnerAnalysis?.frameworkMatches)
            ? learnerAnalysis.frameworkMatches
            : [];
          const update = await fetch("/api/observation-inbox", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: savedObservation.id,
              action: learnerAnalysis ? "analysis_complete" : "processing_failed",
              framework_matches: frameworkMatches,
              next_steps: Array.isArray(learnerAnalysis?.nextSteps)
                ? learnerAnalysis.nextSteps
                : [],
              assessment_context: result.assessmentContext ?? null,
              ai_level:
                frameworkMatches.length === 1
                  ? frameworkMatches[0]?.suggestedLevel || "Per-area judgements"
                  : "Per-area judgements",
            }),
          });
          if (!update.ok) throw new Error("Background analysis could not be saved.");
        })
      );
    } catch {
      await Promise.all(
        savedObservations.map((savedObservation) =>
          savedObservation.id
            ? fetch("/api/observation-inbox", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: savedObservation.id,
                  action: "processing_failed",
                }),
              })
            : Promise.resolve()
        )
      );
    } finally {
      window.dispatchEvent(new Event("oasis:observation-inbox-updated"));
      cachedContext = null;
    }
  }

  async function saveObservation() {
    const safeObservation = replaceLearnerNamesWithInitials(
      observation,
      learners
    );
    const draftReview = reviewPrivacyText(observation);
    const review = draftReview.requiresReview ? draftReview : reviewPrivacyText(safeObservation);
    if (review.requiresReview) {
      setPrivacyError(privacyReviewMessage(review));
      requestAnimationFrame(() => focusObservationPrivacyWarning("capture-observation-text"));
      return;
    }
    if (!safeObservation.trim() || selectedLearners.length === 0) return;

    try {
      setSaving(true);
      setError("");
      const response = await fetch("/api/observation-inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observation: safeObservation,
          observation_date: observationDate,
          learner_ids: selectedLearners,
          observation_category: "unclassified",
          ...(frameworkKey ? { framework_key: frameworkKey } : { use_active_framework: true }),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "The observation could not be saved.");
      }
      const savedObservations = Array.isArray(result.observations)
        ? result.observations
        : [];
      window.dispatchEvent(new Event("oasis:observation-inbox-updated"));
      void analyseSavedObservations(savedObservations, safeObservation);
      await onSaved?.();
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "The observation could not be saved."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      title="Add Observation"
      description="Capture now, then review and confirm the learning matches from the Observation Inbox."
      onClose={onClose}
      panel="observation"
    >
      <div className="p-5 sm:p-7">
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold text-slate-900">Learners</p>
            <p className="text-xs text-slate-500">
              {selectedLearners.length
                ? `${selectedLearners.length} selected`
                : "Select one or more"}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {learners.map((learner) => {
              const selected = selectedLearners.includes(learner.id);
              return (
                <button
                  key={learner.id}
                  type="button"
                  onClick={() => toggleLearner(learner.id)}
                  aria-pressed={selected}
                  aria-label={`${selected ? "Deselect" : "Select"} ${getLearnerInitials(learner)}`}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                    selected
                      ? "border-cyan-500 bg-cyan-50 text-cyan-900 ring-2 ring-cyan-100"
                      : "border-slate-200 bg-white text-slate-600 hover:border-cyan-300"
                  }`}
                >
                  {getLearnerInitials(learner)}
                </button>
              );
            })}
          </div>
        </section>

        <div className="mt-5 grid min-w-0 grid-cols-1 gap-5 md:grid-cols-[180px_minmax(0,1fr)]">
          <label className="block min-w-0">
            <span className="text-sm font-bold text-slate-900">Date</span>
            <input
              type="date"
              value={observationDate}
              max={todayInputValue()}
              onChange={(event) => setObservationDate(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900"
            />
          </label>
          <div className="min-w-0">
            <label htmlFor="capture-observation-text" className="block text-sm font-bold text-slate-900">Observation</label>
            <span className="mt-2 block rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950">
              Use learner initials or school child IDs only. Do not enter full names or full dates of birth.
            </span>
            <ObservationPrivacyWarning editorId="capture-observation-text" text={observation} message={privacyError} />
            <div className="relative mt-3">
              <textarea
                id="capture-observation-text"
                value={observation}
                onChange={(event) => {
                  setError("");
                  setPrivacyError("");
                  setObservation(event.target.value);
                }}
                rows={6}
                maxLength={8000}
                placeholder="Type or dictate an observation using initials only…"
                className="w-full resize-y rounded-2xl border border-slate-300 bg-white px-4 py-3 pr-14 text-sm leading-6 text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              />
              <VoiceDictation
                mode="observation"
                transcriptTargetId="capture-observation-text"
                disabled={saving}
                onTranscript={(text) => {
                  setPrivacyError("");
                  setError("");
                  setObservation((current) => appendDictationText(current, text).slice(0, 8000));
                }}
              />
            </div>
          </div>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void saveObservation()}
            disabled={
              saving ||
              selectedLearners.length === 0 ||
              !observation.trim()
            }
            className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
          >
            {saving ? "Saving…" : "Save to Inbox"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function FocusModal({
  context: classContext,
  onAddObservation,
  onAddTeacherNote,
  onAddGroupTeacherNote,
  onClose,
}: {
  context: ClassActionContext;
  onAddObservation: (learnerIds: string[], trigger: HTMLButtonElement) => void;
  onAddTeacherNote: (item: FocusItem, trigger: HTMLButtonElement) => void;
  onAddGroupTeacherNote: (trigger: HTMLButtonElement) => void;
  onClose: () => void;
}) {
  const [focusOptionById, setFocusOptionById] = useState<
    Record<string, 0 | 1>
  >({});
  const [evidenceChoiceId, setEvidenceChoiceId] = useState<string | null>(null);
  const evidenceChoiceFirstActionRef = useRef<HTMLButtonElement>(null);
  const wholeClassEvidenceButtonRef = useRef<HTMLButtonElement>(null);
  const restoreWholeClassEvidenceFocus = useRef(false);

  useEffect(() => {
    if (evidenceChoiceId) {
      evidenceChoiceFirstActionRef.current?.focus({ preventScroll: true });
    } else if (restoreWholeClassEvidenceFocus.current) {
      restoreWholeClassEvidenceFocus.current = false;
      wholeClassEvidenceButtonRef.current?.focus({ preventScroll: true });
    }
  }, [evidenceChoiceId]);

  const [days, setDays] = useState(() => dailyFocusDates(new Date()));
  const [previewDate, setPreviewDate] = useState<string | null>(null);
  const [dayContext, setDayContext] = useState<{ date: string; context: ClassActionContext | null } | null>(null);
  const [retry, setRetry] = useState(0);
  const showTomorrow = days.tomorrowAvailable && previewDate === days.tomorrow;
  const focusDate = showTomorrow ? days.tomorrow : days.today;
  const wholeClassEvidenceId = `whole-class:${focusDate}`;
  const initialDateMatches = classContext.focusDate === focusDate;

  useEffect(() => {
    const update = () => setDays(dailyFocusDates(new Date()));
    const timer = window.setTimeout(update, Math.max(0, days.nextChangeAt - Date.now()));
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [days]);

  useEffect(() => {
    if (initialDateMatches) return;
    const controller = new AbortController();
    loadFocusContext(focusDate, controller.signal).then((context) => {
      if (!controller.signal.aborted) setDayContext({ date: focusDate, context });
    }).catch(() => {
      if (!controller.signal.aborted) setDayContext({ date: focusDate, context: null });
    });
    return () => controller.abort();
  }, [focusDate, initialDateMatches, retry]);

  const current = initialDateMatches
    ? { context: classContext }
    : dayContext?.date === focusDate ? dayContext : null;
  const context = current?.context;
  const reachedTarget = context?.learners.filter(
    (learner) =>
      (context.weeklyCounts[learner.id] ?? 0) >= context.weeklyTarget
  ).length ?? 0;
  const totalProgress = context?.learners.reduce(
    (total, learner) =>
      total +
      Math.min(context.weeklyCounts[learner.id] ?? 0, context.weeklyTarget),
    0
  ) ?? 0;
  const possibleProgress = context ? context.learners.length * context.weeklyTarget : 0;
  const progress = possibleProgress
    ? Math.round((totalProgress / possibleProgress) * 100)
    : 0;
  return (
    <ModalShell
      title={showTomorrow ? "Tomorrow’s Focus" : "Today’s Focus"}
      description="One shared view of the most useful opportunities suggested by the latest saved class evidence."
      onClose={onClose}
      panel="focus"
    >
      <div className="p-5 sm:p-7">
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="group" aria-label="Focus day" className="flex gap-2">
            {(["Today", "Tomorrow"] as const).map((label) => {
              const tomorrow = label === "Tomorrow";
              const selected = tomorrow === showTomorrow;
              return <button
                key={label}
                type="button"
                aria-pressed={selected}
                disabled={tomorrow && !days.tomorrowAvailable}
                onClick={() => {
                  setPreviewDate(tomorrow ? days.tomorrow : null);
                  setEvidenceChoiceId(null);
                }}
                className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:cursor-not-allowed disabled:opacity-45 ${selected ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}
              >{label}</button>;
            })}
          </div>
          <p className="text-xs font-medium text-slate-500 sm:text-right" role="status">
            {days.tomorrowAvailable ? "Tomorrow’s focus is ready for preparation." : "Tomorrow’s focus becomes available at 3:00 pm local time."}
          </p>
        </div>

        {context && <section className="rounded-2xl border border-cyan-200 bg-cyan-50 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-cyan-950">
                {reachedTarget === context.learners.length && context.learners.length
                  ? "Every learner has reached this week’s observation target."
                  : "The week’s evidence picture is still forming."}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {reachedTarget} of {context.learners.length} learners have reached the weekly target of {context.weeklyTarget}.
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-cyan-800">
              {progress}%
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
            <div
              className="h-full rounded-full bg-cyan-600 transition-all"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
        </section>}

        <WholeClassDailyFocus date={focusDate}>
          {(focus) => classContext.learners.length > 0 && (
              evidenceChoiceId === wholeClassEvidenceId ? <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-sm font-semibold text-slate-800">What would you like to record?</p>
                <p className="mt-1 text-xs text-slate-500">Select the children involved in a group observation, or choose one learner for a private teacher note.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button ref={evidenceChoiceFirstActionRef} type="button" onClick={(event) => onAddObservation(focus.relatedLearners.map((learner) => learner.id), event.currentTarget)} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Journal / group observation</button>
                  <button type="button" onClick={(event) => onAddGroupTeacherNote(event.currentTarget)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">Quick teacher note</button>
                  <button type="button" onClick={() => { restoreWholeClassEvidenceFocus.current = true; setEvidenceChoiceId(null); }} className="px-3 py-2 text-sm font-semibold text-slate-500">Cancel</button>
                </div>
              </div> : <button
                ref={wholeClassEvidenceButtonRef}
                type="button"
                onClick={() => setEvidenceChoiceId(wholeClassEvidenceId)}
                className="mt-2 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 sm:w-auto"
              >
                Record evidence
              </button>
          )}
        </WholeClassDailyFocus>

        {!current ? (
          <OasisLoading compact label="Loading learner priorities…" />
        ) : !context ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-slate-700">
            <p role="alert">Learner priorities couldn’t load.</p>
            <button type="button" className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold" onClick={() => { setDayContext(null); setRetry((attempt) => attempt + 1); }}>Try again</button>
          </div>
        ) : context.focusItems.length ? (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3">
              <span className="mr-1 text-sm font-semibold text-slate-700">
                {context.focusItems.length} learner priorities
              </span>
              {(["Observe", "Support", "Stretch"] as const).map((kind) => {
                const count = context.focusItems.filter(
                  (item) => item.kind === kind
                ).length;
                const summaryClasses =
                  kind === "Support"
                    ? "bg-amber-100 text-amber-800"
                    : kind === "Stretch"
                      ? "bg-purple-100 text-purple-800"
                      : "bg-blue-100 text-blue-800";

                return (
                  <span
                    key={kind}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${summaryClasses}`}
                  >
                    {count} {kind}
                  </span>
                );
              })}
            </div>

            <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
              {context.focusItems.map((item, index) => {
                const guidance = createFallbackFocusGuidance({
                  id: item.guidanceId,
                  kind: item.kind,
                  area: item.area,
                  frameworkStatement: item.frameworkStatement,
                  progressionLabel: item.progressionLabel,
                  descriptor: item.lookFor,
                  savedNextStep: item.prompt,
                });
                const kindClasses =
                  item.kind === "Support"
                    ? "bg-amber-100 text-amber-800"
                    : item.kind === "Stretch"
                      ? "bg-purple-100 text-purple-800"
                      : "bg-blue-100 text-blue-800";
                const selectedSuggestionIndex =
                  focusOptionById[item.guidanceId] ?? 0;
                const selectedSuggestion =
                  guidance.suggestions[selectedSuggestionIndex];

                return (
                  <article
                    key={item.guidanceId}
                    className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400">
                        {index + 1}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${kindClasses}`}
                      >
                        {item.kind}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {item.area}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-slate-900">
                      {item.learnerName}
                    </h3>

                    <p className="mt-2 text-sm leading-5 text-slate-700">{guidance.friendlyGoal}</p>
                    <details className="mt-3 min-w-0">
                      <summary className="cursor-pointer rounded-lg py-2 text-sm font-semibold text-cyan-800">View activity options and framework link</summary>
                    <div className="mt-2 rounded-xl bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {showTomorrow ? "Choose an option for tomorrow" : "Choose an option for today"}
                        </p>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                          {item.readinessLabel}
                        </span>
                      </div>

                      <div className="mt-3 flex rounded-xl bg-slate-200/70 p-1">
                        {guidance.suggestions.map((_, suggestionIndex) => {
                          const isSelected =
                            selectedSuggestionIndex === suggestionIndex;

                          return (
                            <button
                              key={`${item.guidanceId}-option-${suggestionIndex}`}
                              type="button"
                              onClick={() =>
                                setFocusOptionById((current) => ({
                                  ...current,
                                  [item.guidanceId]: suggestionIndex as 0 | 1,
                                }))
                              }
                              aria-pressed={isSelected}
                              className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition ${
                                isSelected
                                  ? "bg-white text-blue-700 shadow-sm"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              Option {suggestionIndex + 1}
                            </button>
                          );
                        })}
                      </div>

                      <section className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                        <h4 className="text-sm font-bold text-slate-900">
                          {selectedSuggestion.title}
                        </h4>
                        <p className="mt-1 text-sm leading-5 text-slate-700">
                          {selectedSuggestion.setup}
                        </p>
                        <div className="mt-2 rounded-lg bg-blue-50 px-2.5 py-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                            Notice
                          </p>
                          <p className="mt-0.5 text-xs leading-5 text-slate-700">
                            {selectedSuggestion.notice}
                          </p>
                        </div>
                        <div className="mt-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            You could ask
                          </p>
                          <ul className="mt-1 space-y-1 text-xs leading-5 text-slate-700">
                            {selectedSuggestion.questions.map((question) => (
                              <li key={question}>“{question}”</li>
                            ))}
                          </ul>
                        </div>
                      </section>
                    </div>

                    <details className="mt-2 text-sm text-slate-600">
                      <summary className="cursor-pointer font-semibold text-slate-500 hover:text-slate-800">
                        Why this priority &amp; framework link
                      </summary>
                      <div className="mt-2 rounded-xl border border-slate-200 p-3 leading-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Why selected
                        </p>
                        <p className="mt-1">{item.reason}</p>
                        <div className="mt-3 border-t border-slate-200 pt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Framework connection
                          </p>
                          <p className="mt-1 text-xs font-semibold text-blue-700">
                            {item.frameworkStatement}
                            {item.progressionLabel
                              ? ` · ${item.progressionLabel}`
                              : ""}
                          </p>
                          <p className="mt-1 text-sm text-slate-700">
                            {item.lookFor}
                          </p>
                        </div>
                      </div>
                    </details>
                    </details>

                    {evidenceChoiceId === item.guidanceId ? (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          How would you like to record it?
                        </p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <button
                            ref={evidenceChoiceFirstActionRef}
                            type="button"
                            onClick={(event) =>
                              onAddObservation([item.learnerId], event.currentTarget)
                            }
                            className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
                          >
                            Journal observation
                          </button>
                          <button
                            type="button"
                            onClick={(event) => onAddTeacherNote(item, event.currentTarget)}
                            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700"
                          >
                            Quick teacher note
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEvidenceChoiceId(item.guidanceId)}
                        className="mt-3 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
                      >
                        Record evidence
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <p className="mt-5 rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            Add learners and observations to begin building Daily Focus.
          </p>
        )}

        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <p className="text-xs font-medium text-emerald-800 sm:text-sm">
            These are priorities, not a checklist. Choose the teaching episode that fits your day and record what the learner can do independently and after one prompt.
          </p>
        </div>
      </div>
    </ModalShell>
  );
}

export default function ClassActionModals({
  panel,
  selectedLearnerIds = [],
  onClose,
  onObservationSaved,
}: Props) {
  const [context, setContext] = useState<ClassActionContext | null>(() => panel === "teacher-note" ? cachedContext : null);
  const [captureLearners, setCaptureLearners] = useState<Learner[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [activePanel, setActivePanel] = useState<ClassActionPanel | null>(panel);
  const [activeLearnerIds, setActiveLearnerIds] = useState(selectedLearnerIds);
  const [focusPrompt, setFocusPrompt] = useState<FocusItem | null>(null);
  const evidenceOpenerRef = useRef<HTMLButtonElement>(null);
  const closeActivePanel = useCallback(() => {
    if (panel === "focus" && activePanel !== "focus") {
      setActivePanel("focus");
      setFocusPrompt(null);
    } else {
      onClose();
    }
  }, [activePanel, onClose, panel]);

  useEffect(() => {
    if (!panel || context || captureLearners) return;
    const controller = new AbortController();

    async function loadPanel() {
      try {
        if (panel === "observation") {
          const learners = await loadCaptureRoster(controller.signal);
          if (!controller.signal.aborted) setCaptureLearners(learners);
        } else {
          const details = panel === "focus"
            ? await loadFocusContext(dailyFocusDates(new Date()).today, controller.signal)
            : await loadContext(attempt > 0);
          if (!controller.signal.aborted) setContext(details);
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Classroom actions could not be loaded."
          );
        }
      }
    }
    void loadPanel();
    return () => controller.abort();
  }, [attempt, captureLearners, context, panel]);

  const ready = context !== null || captureLearners !== null;
  const modalFocusRef = useModalFocus(
    Boolean(panel && (panel !== "teacher-note" || !ready || error)),
    onClose,
    `${ready ? "ready" : "loading"}:${Boolean(error)}`
  );
  const observationFocusRef = useModalFocus(
    panel === "focus" && activePanel === "observation",
    closeActivePanel,
    undefined,
    evidenceOpenerRef
  );

  if (!panel || !activePanel) return null;

  if (error) {
    return createPortal(
      <div ref={modalFocusRef}><ContextMessage
        error={error}
        onClose={onClose}
        panel={panel}
        retry={() => {
          setError("");
          setAttempt((current) => current + 1);
        }}
      /></div>,
      document.body
    );
  }

  if (!ready) {
    return createPortal(
      <div ref={modalFocusRef}><LoadingModal panel={activePanel} onClose={onClose} /></div>,
      document.body
    );
  }

  return createPortal(
    <div ref={modalFocusRef}>
      {panel === "focus" && context && <div hidden={activePanel !== "focus"}>
        <FocusModal context={context} onClose={onClose}
          onAddObservation={(learnerIds, trigger) => {
            evidenceOpenerRef.current = trigger;
            setActiveLearnerIds(learnerIds);
            setActivePanel("observation");
          }}
          onAddTeacherNote={(item, trigger) => {
            evidenceOpenerRef.current = trigger;
            setFocusPrompt(item);
            setActiveLearnerIds([item.learnerId]);
            setActivePanel("teacher-note");
          }}
          onAddGroupTeacherNote={(trigger) => {
            evidenceOpenerRef.current = trigger;
            setFocusPrompt(null);
            setActiveLearnerIds([]);
            setActivePanel("teacher-note");
          }}
        />
      </div>}
      {activePanel === "observation" &&
      <div ref={observationFocusRef}><ObservationModal
        key={`observation:${activeLearnerIds.join(",")}`}
        learners={captureLearners ?? context?.learners ?? []}
        frameworkKey={context?.frameworkKey}
        initialLearnerIds={activeLearnerIds}
        onClose={closeActivePanel}
        onSaved={onObservationSaved}
      /></div>}
      {activePanel === "teacher-note" && context &&
      <TeacherNoteModal
        key={`teacher-note:${activeLearnerIds.join(",")}:${focusPrompt?.guidanceId ?? ""}`}
        learners={context.learners}
        selectedLearnerIds={activeLearnerIds}
        returnFocusRef={panel === "focus" ? evidenceOpenerRef : undefined}
        focusPrompt={
          focusPrompt
            ? {
                area: focusPrompt.area,
                frameworkStatementId: focusPrompt.frameworkStatementId,
                frameworkStatement: focusPrompt.frameworkStatement,
                developmentalLevel: focusPrompt.developmentalLevel,
                lookFor: focusPrompt.lookFor,
              }
            : null
        }
        onSaved={() => {
          cachedContext = null;
        }}
        onClose={closeActivePanel}
      />}
    </div>,
    document.body
  );
}
