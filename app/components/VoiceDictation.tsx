"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { focusObservationPrivacyWarning } from "@/app/components/ObservationPrivacyWarning";
import { animateHeaderEntrance } from "@/app/components/header-panel-motion";
import useModalFocus from "@/app/components/useModalFocus";

import {
  DICTATION_MAX_BYTES,
  DICTATION_MAX_SECONDS,
  type DictationMode,
  validateDictationAudio,
} from "@/lib/dictation";
import styles from "./voice-dictation.module.css";

type VoiceDictationProps = {
  mode: DictationMode;
  disabled?: boolean;
  onTranscript: (text: string) => void;
  transcriptTargetId: string;
};

type DictationStatus =
  | "idle"
  | "requesting"
  | "recording"
  | "transcribing";

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function recordingFileName(mediaType: string) {
  if (mediaType.includes("mp4")) return "oasis-dictation.m4a";
  if (mediaType.includes("ogg")) return "oasis-dictation.ogg";
  if (mediaType.includes("wav")) return "oasis-dictation.wav";
  return "oasis-dictation.webm";
}

function preferredMediaType() {
  if (typeof MediaRecorder === "undefined") return "";

  return (
    ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) =>
      MediaRecorder.isTypeSupported(type)
    ) ?? ""
  );
}

export default function VoiceDictation({
  mode,
  disabled = false,
  onTranscript,
  transcriptTargetId,
}: VoiceDictationProps) {
  const [expanded, setExpanded] = useState(false);
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [status, setStatus] = useState<DictationStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRecordingRef = useRef(false);
  const mountedRef = useRef(true);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();
  const errorRef = useRef<HTMLParagraphElement>(null);
  const observation = mode === "observation";
  const panelFocusRef = useModalFocus(expanded, () => closePanel());

  useEffect(() => {
    if (expanded || !message) return;
    if (observation && document.getElementById(`${transcriptTargetId}-privacy-warning`)) {
      focusObservationPrivacyWarning(transcriptTargetId);
      return;
    }
    const draft = document.getElementById(transcriptTargetId);
    draft?.focus({ preventScroll: true });
    draft?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [expanded, message, observation, transcriptTargetId]);

  useEffect(() => {
    if (!observation || !expanded || !error) return;
    errorRef.current?.focus({ preventScroll: true });
    errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error, expanded, observation]);

  function clearTimers() {
    if (timerRef.current) clearInterval(timerRef.current);
    if (maxTimerRef.current) clearTimeout(maxTimerRef.current);
    timerRef.current = null;
    maxTimerRef.current = null;
  }

  function releaseMicrophone() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearTimers();
      releaseMicrophone();
      const recorder = recorderRef.current;

      if (recorder?.state === "recording") recorder.stop();
      recorderRef.current = null;
      chunksRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (observation || !expanded || status !== "idle") return;

    function closeWhenClickingOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setExpanded(false);
    }

    document.addEventListener("mousedown", closeWhenClickingOutside);

    return () => {
      document.removeEventListener("mousedown", closeWhenClickingOutside);
    };
  }, [expanded, observation, status]);

  async function sendRecording(blob: Blob) {
    const mediaType = blob.type || "audio/webm";
    const audio = new File([blob], recordingFileName(mediaType), {
      type: mediaType,
    });
    const validationError = validateDictationAudio(audio);

    if (validationError) {
      setError(validationError);
      setStatus("idle");
      return;
    }

    if (audio.size > DICTATION_MAX_BYTES) {
      setError("That recording is too large. Keep voice notes under three minutes.");
      setStatus("idle");
      return;
    }

    try {
      setStatus("transcribing");
      const formData = new FormData();
      formData.append("audio", audio);
      formData.append("mode", mode);
      formData.append("privacyConfirmed", "true");

      const response = await fetch("/api/transcribe-dictation", {
        method: "POST",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));

      if (!mountedRef.current) return;
      if (!response.ok || typeof result.text !== "string" || !result.text.trim()) {
        throw new Error(
          result.error || "OASIS could not transcribe that recording. Please try again."
        );
      }

      onTranscript(result.text);
      setExpanded(false);
      setMessage(
        result.reviewRequired === true
          ? "Added the transcript. Remove the highlighted details before saving."
          : result.polished === false
          ? "Added the transcript. Review it before saving."
          : mode === "observation"
            ? "Added a polished observation draft. Review it before saving."
            : "Added a polished note draft. Review it before saving."
      );
    } catch (transcriptionError) {
      setError(
        transcriptionError instanceof Error
          ? transcriptionError.message
          : "OASIS could not transcribe that recording. Please try again."
      );
    } finally {
      if (mountedRef.current) setStatus("idle");
    }
  }

  async function startRecording() {
    setError("");
    setMessage("");
    cancelRecordingRef.current = false;

    if (!privacyConfirmed) {
      setError("Confirm the privacy reminder before recording.");
      return;
    }

    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      setStatus("requesting");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      if (cancelRecordingRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        if (mountedRef.current) setStatus("idle");
        return;
      }

      const mediaType = preferredMediaType();
      const recorder = mediaType
        ? new MediaRecorder(stream, { mimeType: mediaType })
        : new MediaRecorder(stream);

      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      setSeconds(0);

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      });
      recorder.addEventListener(
        "stop",
        () => {
          clearTimers();
          releaseMicrophone();
          recorderRef.current = null;

          if (cancelRecordingRef.current) {
            chunksRef.current = [];
            cancelRecordingRef.current = false;
            if (mountedRef.current) setStatus("idle");
            return;
          }

          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          chunksRef.current = [];

          if (mountedRef.current) void sendRecording(blob);
        },
        { once: true }
      );
      recorder.start(1_000);
      setStatus("recording");
      timerRef.current = setInterval(() => {
        setSeconds((current) => current + 1);
      }, 1_000);
      maxTimerRef.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, DICTATION_MAX_SECONDS * 1_000);
    } catch (recordingError) {
      clearTimers();
      releaseMicrophone();
      recorderRef.current = null;
      setStatus("idle");
      setError(
        recordingError instanceof DOMException && recordingError.name === "NotAllowedError"
          ? "Microphone access was not allowed. Enable it in your browser and try again."
          : "OASIS could not start the microphone. Please try again."
      );
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
  }

  function closePanel() {
    setExpanded(false);

    if (status === "recording") {
      cancelRecordingRef.current = true;
      const recorder = recorderRef.current;
      if (recorder?.state === "recording") recorder.stop();
    } else if (status === "requesting") {
      cancelRecordingRef.current = true;
    }
  }

  const busy = status !== "idle";
  const preparingTranscript = mode === "observation" && status === "transcribing";
  const buttonLabel =
    status === "recording"
      ? `Recording voice note, ${formatDuration(seconds)}`
      : status === "transcribing"
        ? "Transcribing voice note"
        : "Dictate with microphone";

  const panel = expanded && (
    <div
      ref={panelFocusRef}
      role="dialog"
      aria-modal="true"
      aria-label="Voice dictation"
      id={panelId}
      className={`overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xl [-webkit-overflow-scrolling:touch] ${observation
        ? "max-h-full w-full min-w-0 max-w-sm"
        : "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 max-h-[calc(100dvh-1.5rem)] sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-12 sm:max-h-[min(80dvh,36rem)] sm:w-96 sm:shadow-xl"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">Voice dictation</p>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">
            OASIS will turn your recording into an editable draft.
          </p>
        </div>
        <button
          type="button"
          onClick={closePanel}
          aria-label={status === "recording" ? "Cancel voice recording" : "Close voice dictation"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="h-4 w-4"
            >
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
        </button>
      </div>

      {preparingTranscript ? (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-900">Preparing your transcript…</p>
          <div aria-hidden="true" className="mt-3 space-y-2.5">
            <div className={`${styles.revealLine} h-2 w-full rounded-full bg-slate-200`} />
            <div className={`${styles.revealLine} h-2 w-5/6 rounded-full bg-slate-200`} />
            <div className={`${styles.revealLine} h-2 w-3/5 rounded-full bg-slate-200`} />
          </div>
        </div>
      ) : (
        <>
          <label className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            <input
              type="checkbox"
              checked={privacyConfirmed}
              onChange={(event) => setPrivacyConfirmed(event.target.checked)}
              disabled={busy}
              className="mt-1 h-4 w-4 shrink-0 accent-cyan-700"
            />
            <span>
              I will use learner initials only and will not record medical,
              safeguarding, family-contact or other sensitive information. Audio is
              sent to OpenAI for transcription and is not saved by OASIS.
            </span>
          </label>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            {status === "recording" ? (
              <button
                type="button"
                onClick={stopRecording}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
              >
                Stop recording · {formatDuration(seconds)}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={disabled || busy || !privacyConfirmed}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {status === "requesting"
                  ? "Opening microphone…"
                  : status === "transcribing"
                    ? "Transcribing and polishing…"
                    : "Start recording"}
              </button>
            )}
            <span className="text-xs text-slate-500">
              Up to 3 minutes. You can edit the draft before saving.
            </span>
          </div>
        </>
      )}

      {error && (
        <p ref={errorRef} role="alert" tabIndex={-1} className="mt-3 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
    </div>
  );

  return (
    <div ref={rootRef} className="absolute right-3 top-3 z-30">
      <button
        type="button"
        onClick={(event) => {
          if (observation && !expanded) {
            animateHeaderEntrance(event.currentTarget, { dialogId: panelId });
            event.currentTarget.focus({ preventScroll: true });
          }
          setExpanded((current) => !current);
        }}
        disabled={disabled || busy}
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={buttonLabel}
        title={buttonLabel}
        className={`relative flex h-9 w-9 items-center justify-center rounded-xl border bg-white shadow-sm transition focus:outline-none focus:ring-2 focus:ring-cyan-200 disabled:cursor-not-allowed disabled:opacity-60 ${
          status === "recording"
            ? "border-red-300 text-red-600"
            : status === "transcribing" || status === "requesting"
              ? "border-cyan-300 text-cyan-700"
              : expanded
                ? "border-cyan-400 text-cyan-800"
                : "border-slate-200 text-slate-600 hover:border-cyan-300 hover:text-cyan-800"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-[18px] w-[18px]"
        >
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M6.5 10.5a5.5 5.5 0 0 0 11 0" />
          <path d="M12 16v4" />
          <path d="M9 20h6" />
        </svg>
        {status === "recording" && (
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full border-2 border-white bg-red-500" />
        )}
      </button>

      {expanded && observation && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center overflow-hidden bg-black/30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget && !busy) closePanel();
          }}
        >
          {panel}
        </div>,
        document.body
      )}
      {expanded && !observation && (
        <>
          <button
            type="button"
            aria-label="Close voice dictation"
            onClick={closePanel}
            className="fixed inset-0 z-40 cursor-default bg-black/20 sm:hidden"
          />
          {panel}
        </>
      )}
      <span role="status" className="sr-only">{preparingTranscript ? "Preparing your transcript…" : message}</span>
    </div>
  );
}
