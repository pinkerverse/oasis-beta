"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type MouseEvent } from "react";

import AccountModal from "@/app/components/AccountModal";
import LeuvenIcon from "@/app/components/LeuvenIcon";
import WorkspaceIcon from "@/app/components/WorkspaceIcon";
import ClassActionModals, {
  type ClassActionPanel,
} from "@/app/components/ClassActionModals";
import ObservationInboxModal from "@/app/components/ObservationInboxModal";
import OasisAssistantPanel, { type AssistantMode } from "@/app/components/OasisAssistantPanel";
import { usePwaInstall } from "@/app/components/PwaInstallProvider";
import AppearanceToggle from "@/app/components/AppearanceToggle";
import { animateHeaderEntrance, type HeaderPanel } from "@/app/components/header-panel-motion";
import { inboxBadgeLabel } from "@/lib/observation-inbox";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import styles from "./oasis-header.module.css";

type HeaderPage =
  | "class"
  | "learner-intelligence"
  | "classroom-insights"
  | "class-attainment"
  | "school-overview"
  | "planning"
  | "leuven"
  | null;

type OasisHeaderProps = {
  activePage?: HeaderPage;
  className?: string;
  selectedLearnerIds?: string[];
  accountName?: string;
  accountEmail?: string;
  onPTCNotes?: () => void;
  onReportHelper?: () => void;
  onUploadDocuments?: () => void;
  onReportFormats?: () => void;
  onAddObservation?: () => void;
  onTeacherNote?: () => void;
  onTodaysFocus?: () => void;
  onSettings?: () => void;
  ptcNotesRequiresLearnerSelection?: boolean;
  ptcNotesActive?: boolean;
  reportHelperActive?: boolean;
  documentUploadActive?: boolean;
  reportFormatsActive?: boolean;
  addObservationActive?: boolean;
  teacherNoteActive?: boolean;
  todaysFocusActive?: boolean;
  settingsActive?: boolean;
};

function isClassActionPanel(panel: string): panel is ClassActionPanel {
  return panel === "observation" || panel === "teacher-note" || panel === "focus";
}

function panelHref(panel: string, selectedLearnerIds: string[]) {
  const params = new URLSearchParams({ panel });

  if (selectedLearnerIds.length > 0) {
    params.set("learner", selectedLearnerIds[0]);
  }

  return `/?${params.toString()}`;
}

function actionButtonClasses(active: boolean) {
  return `${styles.hoverLift} group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border p-0 text-sm font-semibold shadow-sm transition active:border-slate-900 active:bg-slate-900 active:text-white sm:h-11 sm:w-11 ${
    active
      ? "border-slate-900 bg-slate-900 text-white"
      : "border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50"
  }`;
}

function HeaderTooltip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-1/2 top-full z-[70] mt-2 w-max max-w-48 -translate-x-1/2 translate-y-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-center text-xs font-semibold leading-4 text-slate-700 opacity-0 shadow-lg transition group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
    >
      {label}
    </span>
  );
}

function ClassIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M3.5 19c.4-4 2.2-6 5.5-6s5.1 2 5.5 6" />
      <path d="M14.5 14c3.7-.6 5.6 1.1 6 4" />
    </svg>
  );
}

const menuPanelClasses = "absolute right-0 top-full mt-2 max-h-[calc(100dvh-6rem-env(safe-area-inset-top))] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-2 shadow-xl";
const menuRowClasses = "w-full rounded-xl px-3 py-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-600";
const menuItemClasses = `${menuRowClasses} font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400`;
const menuSectionLabelClasses = "px-3 py-2 text-xs font-semibold text-slate-500";
const menuDividerClasses = "mt-1 border-t border-slate-100 pt-1";

type ToolPathIcon = "class" | "upload" | "report" | "ptc" | "note" | "settings" | "install" | "briefing";
type ToolIcon = ToolPathIcon | "learner" | "classroom" | "attainment" | "leuven";
const toolItemClasses = `${menuItemClasses} flex items-center gap-3 disabled:opacity-50 disabled:hover:bg-transparent`;

function ToolMenuContent({ icon, label, description }: { icon: ToolIcon; label: string; description?: string }) {
  const paths: Record<ToolPathIcon, string> = {
    class: "M3.5 19c.4-4 2.2-6 5.5-6s5.1 2 5.5 6M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0m2.5 6c3.7-.6 5.6 1.1 6 4M19.4 9a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0",
    briefing: "M9 18h6m-5 3h4m-5-6c0-2-3-2.8-3-6a6 6 0 1 1 12 0c0 3.2-3 4-3 6",
    upload: "M12 16V4m-4 4 4-4 4 4M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4",
    report: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Zm0 0v5h5M8 12h8M8 16h5",
    note: "M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6M15 4l5 5M10 14l1-5 7-7 5 5-7 7-6 1Z",
    ptc: "M14 4H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1v4l4-4h4a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2ZM19 9h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-3a2 2 0 0 1-2-2",
    settings: "M4 7h16M4 17h16M8 4v6M16 14v6",
    install: "M12 3v12m0 0 5-5m-5 5-5-5M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2",
  };
  return <>
    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
      {icon === "leuven" ? <LeuvenIcon className="h-4 w-4" /> : icon === "learner" || icon === "classroom" || icon === "attainment" ? (
        <WorkspaceIcon icon={icon} className="h-4 w-4" />
      ) : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d={paths[icon]} /></svg>}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block leading-5">{label}</span>
      {description && <span className="mt-0.5 block text-xs font-normal leading-4 text-slate-500">{description}</span>}
    </span>
  </>;
}

export default function OasisHeader({
  activePage = null,
  className = "",
  selectedLearnerIds = [],
  accountName: suppliedAccountName = "",
  accountEmail: suppliedAccountEmail = "",
  onPTCNotes,
  onReportHelper,
  onUploadDocuments,
  onReportFormats,
  onAddObservation,
  onTeacherNote,
  onTodaysFocus,
  onSettings,
  ptcNotesRequiresLearnerSelection = false,
  ptcNotesActive = false,
  reportHelperActive = false,
  documentUploadActive = false,
  reportFormatsActive = false,
  addObservationActive = false,
  teacherNoteActive = false,
  todaysFocusActive = false,
  settingsActive = false,
}: OasisHeaderProps) {
  const router = useRouter();
  const { isStandalone, openInstallGuide } = usePwaInstall();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [assistantMode, setAssistantMode] = useState<AssistantMode | null>(null);
  const assistantId = useId();
  const assistantButtonRef = useRef<HTMLButtonElement>(null);
  const toolsMenuId = useId();
  const profileMenuId = useId();
  const toolsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const toolsButtonRef = useRef<HTMLButtonElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [classActionPanel, setClassActionPanel] =
    useState<ClassActionPanel | null>(null);
  const [loadedAccountName, setLoadedAccountName] = useState("");
  const [loadedAccountEmail, setLoadedAccountEmail] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [accountRole, setAccountRole] = useState("");
  const [accountMode, setAccountMode] = useState("");
  const [temporaryOwner, setTemporaryOwner] = useState(false);
  const [hasClass, setHasClass] = useState(false);
  const [schoolAdmin, setSchoolAdmin] = useState(false);
  const [platformOwner, setPlatformOwner] = useState(false);
  const [showObservationInbox, setShowObservationInbox] = useState(false);
  const [observationInboxCount, setObservationInboxCount] = useState(0);
  const hasLearnerSelection = selectedLearnerIds.length > 0;
  const learnerInsightHref = selectedLearnerIds.length === 1
    ? `/learner-intelligence?${new URLSearchParams({ learner: selectedLearnerIds[0] }).toString()}`
    : "/learner-intelligence";
  const accountName = suppliedAccountName || loadedAccountName;
  const accountEmail = suppliedAccountEmail || loadedAccountEmail;

  useEffect(() => {
    let cancelled = false;

    async function loadHeaderAccount() {
      const supabase = createBrowserSupabaseClient();
      const [{ data }, accountResponse] = await Promise.all([
        supabase.auth.getUser(),
        fetch("/api/account", { cache: "no-store" }),
      ]);

      if (cancelled || !data.user) return;

      const metadata = data.user.user_metadata;
      const name =
        typeof metadata?.full_name === "string"
          ? metadata.full_name
          : typeof metadata?.name === "string"
            ? metadata.name
            : "";

      setLoadedAccountName(name);
      setLoadedAccountEmail(data.user.email ?? "");

      if (accountResponse.ok) {
        const account = await accountResponse.json().catch(() => ({}));
        if (cancelled) return;
        setSchoolName(
          typeof account.school?.name === "string" ? account.school.name : ""
        );
        setAccountRole(typeof account.role === "string" ? account.role : "");
        setAccountMode(
          typeof account.accountMode === "string" ? account.accountMode : ""
        );
        setTemporaryOwner(account.isTemporaryOwner === true);
        setHasClass(account.hasClass === true);
        setSchoolAdmin(account.isSchoolAdmin === true);
        setPlatformOwner(account.isPlatformOwner === true);
      }
    }

    void loadHeaderAccount();

    return () => {
      cancelled = true;
    };
  }, [suppliedAccountEmail, suppliedAccountName]);

  const refreshObservationInboxCount = useCallback(async () => {
    if (!hasClass) return;
    try {
      const response = await fetch("/api/observation-inbox?count=1", {
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        setObservationInboxCount(
          typeof result.count === "number" ? result.count : 0
        );
      }
    } catch {
      // The header remains usable if the count cannot be refreshed.
    }
  }, [hasClass]);

  useEffect(() => {
    if (!hasClass) return;
    const initialRefresh = window.setTimeout(
      () => void refreshObservationInboxCount(),
      0
    );
    const refresh = () => void refreshObservationInboxCount();
    const refreshOnVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("oasis:observation-inbox-updated", refresh);
    document.addEventListener("visibilitychange", refreshOnVisible);
    return () => {
      window.clearTimeout(initialRefresh);
      window.removeEventListener("oasis:observation-inbox-updated", refresh);
      document.removeEventListener("visibilitychange", refreshOnVisible);
    };
  }, [hasClass, refreshObservationInboxCount]);

  useEffect(() => {
    if (!showToolsMenu && !showProfileMenu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!toolsRef.current?.contains(event.target)) setShowToolsMenu(false);
      if (!profileRef.current?.contains(event.target)) setShowProfileMenu(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showToolsMenu) toolsButtonRef.current?.focus();
      else if (showProfileMenu) profileButtonRef.current?.focus();
      setShowToolsMenu(false);
      setShowProfileMenu(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [showToolsMenu, showProfileMenu]);

  const nameParts = accountName.trim().split(/\s+/).filter(Boolean);
  const profileInitials = nameParts.length
    ? nameParts
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()
    : accountEmail
      ? accountEmail.slice(0, 2).toUpperCase()
      : "ME";

  function runPanelAction(panel: HeaderPanel, callback: (() => void) | undefined, trigger: HTMLButtonElement) {
    animateHeaderEntrance(trigger, panel);
    const opener = toolsRef.current?.contains(trigger) ? toolsButtonRef.current : trigger;
    opener?.focus({ preventScroll: true });
    setShowToolsMenu(false);
    setShowProfileMenu(false);
    if (callback) {
      callback();
      return;
    }

    if (isClassActionPanel(panel)) {
      setClassActionPanel(panel);
      return;
    }

    router.push(panelHref(panel, selectedLearnerIds));
  }

  function openSettings(event: MouseEvent<HTMLButtonElement>) {
    animateHeaderEntrance(event.currentTarget, onSettings || hasClass ? "settings" : "account");
    const opener = showToolsMenu ? toolsButtonRef.current : profileButtonRef.current;
    opener?.focus({ preventScroll: true });
    setShowToolsMenu(false);
    setShowProfileMenu(false);

    if (onSettings) {
      onSettings();
      return;
    }

    if (hasClass) {
      router.push(panelHref("settings", []));
      return;
    }

    setShowAccountModal(true);
  }

  function openAccount(event: MouseEvent<HTMLButtonElement>) {
    animateHeaderEntrance(event.currentTarget, "account");
    profileButtonRef.current?.focus({ preventScroll: true });
    setShowProfileMenu(false);
    setShowAccountModal(true);
  }

  function openInstall(event: MouseEvent<HTMLButtonElement>) {
    animateHeaderEntrance(event.currentTarget, "install");
    setShowToolsMenu(false);
    setShowProfileMenu(false);
    openInstallGuide();
  }

  const closeAccountModal = useCallback(() => {
    setShowAccountModal(false);
  }, []);

  function closeAssistant() {
    setAssistantMode(null);
    (assistantMode === "briefing" ? toolsButtonRef : assistantButtonRef).current?.focus({ preventScroll: true });
  }

  function openAssistant(mode: AssistantMode, trigger: HTMLButtonElement) {
    if (assistantMode === mode) {
      closeAssistant();
      return;
    }
    animateHeaderEntrance(trigger, { floatingId: assistantId });
    setShowToolsMenu(false);
    setShowProfileMenu(false);
    setAssistantMode(mode);
  }

  const classActive = activePage === "class";
  const learnerIntelligenceActive = activePage === "learner-intelligence";
  const classroomInsightsActive = activePage === "classroom-insights";
  const classAttainmentActive = activePage === "class-attainment";
  const schoolOverviewActive = activePage === "school-overview";

  return (
    <header
      className={`oasis-workspace-header sticky top-0 z-40 border-b border-slate-200 bg-white/95 px-2 pt-[env(safe-area-inset-top)] shadow-sm backdrop-blur sm:px-4 ${className}`}
    >
      <div className="mx-auto flex min-h-20 max-w-7xl items-center gap-1 max-[375px]:flex-wrap max-[375px]:py-2 sm:min-h-24 sm:gap-4">
        <Link
          href={hasClass ? "/" : "/school-overview"}
          aria-label="Back to OASIS dashboard"
          className="flex shrink-0 flex-col items-center gap-1 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
        >
          <span className="oasis-header-icon relative block size-10 overflow-hidden rounded-xl sm:size-11 md:size-[3.025rem]">
            <Image
              src="/icons/oasis-192.png"
              alt=""
              width={49}
              height={49}
              className="h-full w-full"
            />
          </span>
          {/* The original lettering occupies the bottom strip of the transparent logo asset. */}
          <span className="relative hidden h-[9px] w-[50px] overflow-hidden md:block" aria-hidden="true">
            <Image
              src="/oasis-logo.png"
              alt=""
              width={50}
              height={50}
              className="oasis-header-wordmark absolute -top-[35px] left-1/2 w-[50px] max-w-none -translate-x-1/2"
            />
          </span>
        </Link>

        <div className={`ml-auto flex min-w-0 items-center gap-1 sm:gap-1.5 ${hasClass ? "max-[375px]:w-full max-[375px]:justify-end" : ""}`}>
          {hasClass && (
            <button
              ref={assistantButtonRef}
              type="button"
              aria-label="Ask OASIS"
              aria-haspopup="dialog"
              aria-expanded={assistantMode === "chat"}
              aria-controls={assistantMode === "chat" ? assistantId : undefined}
              onClick={(event) => openAssistant("chat", event.currentTarget)}
              className={`${styles.hoverLift} ${styles.assistantButton} relative inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl px-1.5 text-[10px] font-bold leading-none shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 sm:h-11 sm:px-3 sm:text-sm`}
            >
              <span className="flex flex-col items-center gap-0.5 sm:flex-row sm:gap-1"><span>Ask</span><span>OASIS</span></span>
            </button>
          )}
          {hasClass && (
            <>
              <Link
                href="/"
                aria-label="Your Class"
                aria-current={classActive ? "page" : undefined}
                className={`${actionButtonClasses(classActive)} hidden md:flex`}
              >
                <ClassIcon />
                <HeaderTooltip label="Your Class" />
              </Link>

              <Link
                href={learnerInsightHref}
                aria-label="Learner Insight"
                aria-current={learnerIntelligenceActive ? "page" : undefined}
                className={`${actionButtonClasses(learnerIntelligenceActive)} hidden md:flex`}
              >
                <WorkspaceIcon icon="learner" />
                <HeaderTooltip label="Learner Insight" />
              </Link>

              <Link
                href="/classroom-insights"
                aria-label="Classroom Intelligence"
                aria-current={classroomInsightsActive ? "page" : undefined}
                className={`${actionButtonClasses(classroomInsightsActive)} hidden md:flex`}
              >
                <WorkspaceIcon icon="classroom" />
                <HeaderTooltip label="Classroom Intelligence" />
              </Link>

              <Link
                href="/class-attainment"
                aria-label="Class Attainment"
                aria-current={classAttainmentActive ? "page" : undefined}
                className={`${actionButtonClasses(classAttainmentActive)} hidden md:flex`}
              >
                <WorkspaceIcon icon="attainment" />
                <HeaderTooltip label="Class Attainment" />
              </Link>

              <Link
                href="/planning"
                aria-label="Weekly planning"
                aria-current={activePage === "planning" ? "page" : undefined}
                className={actionButtonClasses(activePage === "planning")}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18M7 14h3m4 0h3M7 17h3" /></svg>
                <HeaderTooltip label="Weekly planning" />
              </Link>

              <button
                type="button"
                onClick={(event) => {
                  animateHeaderEntrance(event.currentTarget, "inbox");
                  event.currentTarget.focus({ preventScroll: true });
                  setShowObservationInbox(true);
                }}
                aria-label={`Observation Inbox${observationInboxCount ? `, ${observationInboxCount} awaiting review` : ""}`}
                className={actionButtonClasses(showObservationInbox)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                  <path d="M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4Z" />
                  <path d="M2 14h5l2 3h6l2-3h5" />
                </svg>
                <HeaderTooltip label="Observation Inbox" />
                {observationInboxCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
                    {inboxBadgeLabel(observationInboxCount)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={(event) => runPanelAction("observation", onAddObservation, event.currentTarget)}
                aria-label="Add Observation"
                className={actionButtonClasses(
                  addObservationActive || classActionPanel === "observation"
                )}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <HeaderTooltip label="Add Observation" />
              </button>

              <button
                type="button"
                onClick={(event) => runPanelAction("teacher-note", onTeacherNote, event.currentTarget)}
                aria-label="Teacher Note"
                className={`${actionButtonClasses(
                  teacherNoteActive || classActionPanel === "teacher-note"
                )} hidden md:flex`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 4.5h9.5A2.5 2.5 0 0 1 18 7v12.5H8A2 2 0 0 1 6 17.5v-13Z"
                  />
                  <path strokeLinecap="round" d="M9 9h6M9 12.5h4" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.2 4.8V3.6a1.8 1.8 0 0 1 3.6 0v1.2M15.3 4.8h5.4v4.5h-5.4z"
                  />
                </svg>
                <HeaderTooltip label="Teacher Note" />
              </button>

              <button
                type="button"
                onClick={(event) => runPanelAction("focus", onTodaysFocus, event.currentTarget)}
                aria-label="Today’s Focus"
                className={actionButtonClasses(
                  todaysFocusActive || classActionPanel === "focus"
                )}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
                  <circle cx="12" cy="12" r="8" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <HeaderTooltip label="Today’s Focus" />
              </button>
            </>
          )}

          {hasClass && (
            <div ref={toolsRef} className="relative">
              <button ref={toolsButtonRef} type="button" aria-label="Tools" aria-expanded={showToolsMenu} aria-controls={toolsMenuId}
                onClick={(event) => {
                  if (!showToolsMenu) animateHeaderEntrance(event.currentTarget, { menuId: toolsMenuId });
                  setShowToolsMenu(!showToolsMenu);
                  setShowProfileMenu(false);
                }}
                className={actionButtonClasses(showToolsMenu || activePage === "leuven" || ptcNotesActive || reportHelperActive || documentUploadActive || reportFormatsActive || settingsActive)}>
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
                <HeaderTooltip label="Tools" />
              </button>
              {showToolsMenu && <nav id={toolsMenuId} aria-label="Class tools" className={`${menuPanelClasses} w-80 max-w-[calc(100vw-5rem)]`}>
                <p className={menuSectionLabelClasses}>Classroom tools</p>
                <button type="button" aria-haspopup="dialog" onClick={(event) => openAssistant("briefing", event.currentTarget)} className={`${toolItemClasses} ${styles.briefingButton}`}><ToolMenuContent icon="briefing" label="Weekly Briefing" /></button>
                <button type="button" aria-label="Upload documents" onClick={(event) => runPanelAction("documents", onUploadDocuments, event.currentTarget)} className={toolItemClasses}><ToolMenuContent icon="upload" label="Upload documents" description="Add private learner context" /></button>
                <div className={menuDividerClasses}><p className={menuSectionLabelClasses}>Reports & reflection</p></div>
                <button type="button" aria-label="PTC Notes" onClick={(event) => runPanelAction("ptc", onPTCNotes, event.currentTarget)} disabled={ptcNotesRequiresLearnerSelection && !hasLearnerSelection} className={toolItemClasses}><ToolMenuContent icon="ptc" label="PTC Notes" description={ptcNotesRequiresLearnerSelection && !hasLearnerSelection ? "Select a learner in My Class" : "Prepare conference summaries"} /></button>
                <button type="button" aria-label="Report Helper" onClick={(event) => runPanelAction("report", onReportHelper, event.currentTarget)} className={toolItemClasses}><ToolMenuContent icon="report" label="Report Helper" description="Prepare and export mid-year reports" /></button>
                <button type="button" aria-label="School report formats" onClick={(event) => runPanelAction("report-formats", onReportFormats, event.currentTarget)} className={toolItemClasses}><ToolMenuContent icon="settings" label="School report formats" description="Teach OASIS your required structure" /></button>
                <div className={`${menuDividerClasses} md:hidden`}>
                  <Link href="/" aria-current={classActive ? "page" : undefined} onClick={() => setShowToolsMenu(false)} className={toolItemClasses}><ToolMenuContent icon="class" label="Your Class" /></Link>
                  <button type="button" aria-label="Teacher Note" onClick={(event) => runPanelAction("teacher-note", onTeacherNote, event.currentTarget)} className={toolItemClasses}><ToolMenuContent icon="note" label="Teacher Note" /></button>
                  <Link href={learnerInsightHref} aria-current={learnerIntelligenceActive ? "page" : undefined} onClick={() => setShowToolsMenu(false)} className={toolItemClasses}><ToolMenuContent icon="learner" label="Learner Insight" /></Link>
                  <Link href="/classroom-insights" aria-current={classroomInsightsActive ? "page" : undefined} onClick={() => setShowToolsMenu(false)} className={toolItemClasses}><ToolMenuContent icon="classroom" label="Classroom Intelligence" /></Link>
                  <Link href="/class-attainment" aria-current={classAttainmentActive ? "page" : undefined} onClick={() => setShowToolsMenu(false)} className={toolItemClasses}><ToolMenuContent icon="attainment" label="Class Attainment" /></Link>
                </div>
                <div className={menuDividerClasses}>
                  <Link href="/leuven" aria-current={activePage === "leuven" ? "page" : undefined} onClick={() => setShowToolsMenu(false)} className={toolItemClasses}><ToolMenuContent icon="leuven" label="Leuven scales" description="Optional wellbeing & involvement observations" /></Link>
                  <button type="button" aria-label="Settings" onClick={openSettings} className={toolItemClasses}><ToolMenuContent icon="settings" label="Settings" /></button>
                  {!isStandalone && <button type="button" aria-label="Install OASIS" onClick={openInstall} className={toolItemClasses}><ToolMenuContent icon="install" label="Install OASIS" description="Add OASIS to this device" /></button>}
                </div>
              </nav>}
            </div>
          )}

          <div ref={profileRef} className="relative">
            <button
              ref={profileButtonRef}
              type="button"
              onClick={(event) => {
                if (!showProfileMenu) animateHeaderEntrance(event.currentTarget, { menuId: profileMenuId });
                setShowProfileMenu(!showProfileMenu);
                setShowToolsMenu(false);
              }}
              aria-expanded={showProfileMenu}
              aria-controls={profileMenuId}
              aria-haspopup="menu"
              aria-label="Profile menu"
              className={`${styles.hoverLift} relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition sm:h-11 sm:w-11 ${
                showProfileMenu
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {profileInitials}
            </button>

            {showProfileMenu && (
              <div
                id={profileMenuId}
                role="menu"
                className={`${menuPanelClasses} w-52 max-w-[calc(100vw-2rem)]`}
              >
                <p className="truncate border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
                  {accountName || accountEmail || "My account"}
                </p>

                <div role="group" aria-label="Appearance" className="space-y-2 border-b border-slate-100 px-3 py-2">
                  <p className="text-xs font-semibold text-slate-500">Appearance</p>
                  <AppearanceToggle inMenu />
                </div>

                {schoolAdmin && <Link href="/school-overview" role="menuitem" aria-current={schoolOverviewActive ? "page" : undefined} onClick={() => setShowProfileMenu(false)} className={`block ${menuItemClasses}`}>School Overview</Link>}

                {platformOwner && (
                  <Link
                    href="/oasis-admin/beta-access"
                    role="menuitem"
                    className={`${menuRowClasses} block bg-gradient-to-r from-cyan-50 to-indigo-50 font-semibold text-cyan-900 hover:from-cyan-100 hover:to-indigo-100`}
                  >
                    OASIS Beta Access
                  </Link>
                )}

                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup="dialog"
                  onClick={openAccount}
                  className={menuItemClasses}
                >
                  My account
                </button>

                {!isStandalone && (
                  <button type="button" role="menuitem" onClick={openInstall} className={menuItemClasses}>
                    Install OASIS
                  </button>
                )}

                <form action="/auth/signout" method="post">
                  <button
                    type="submit"
                    role="menuitem"
                    className={menuItemClasses}
                  >
                    Sign out
                  </button>
                </form>
              </div>
            )}
          </div>


        </div>
      </div>

      {hasClass && (
        <OasisAssistantPanel
          key={selectedLearnerIds.length === 1 ? selectedLearnerIds[0] : "class"}
          id={assistantId}
          mode={assistantMode}
          learnerId={selectedLearnerIds.length === 1 ? selectedLearnerIds[0] : undefined}
          onClose={closeAssistant}
        />
      )}

      {showAccountModal && (
        <AccountModal
          accountEmail={accountEmail}
          accountMode={accountMode}
          accountName={accountName}
          accountRole={accountRole}
          hasClass={hasClass}
          isPlatformOwner={platformOwner}
          isSchoolAdmin={schoolAdmin}
          isTemporaryOwner={temporaryOwner}
          onClose={closeAccountModal}
          onProfileSaved={({ email, name }) => {
            setLoadedAccountEmail(email);
            setLoadedAccountName(name);
          }}
          schoolName={schoolName}
        />
      )}

      {showObservationInbox && (
        <ObservationInboxModal
          onClose={() => setShowObservationInbox(false)}
          onChanged={refreshObservationInboxCount}
        />
      )}

      <ClassActionModals
        key={`${classActionPanel ?? "closed"}:${selectedLearnerIds.join(",")}`}
        panel={classActionPanel}
        selectedLearnerIds={selectedLearnerIds}
        onClose={() => setClassActionPanel(null)}
        onObservationSaved={refreshObservationInboxCount}
      />
    </header>
  );
}
