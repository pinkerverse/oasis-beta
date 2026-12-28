const dialog = (label: string) => `[role="dialog"][aria-labelledby="${label}"]`;
const classroomAction = (panel: string) => `[data-header-panel="${panel}"]`;

const panelSelectors = {
  inbox: dialog("observation-inbox-title"),
  observation: [dialog("add-observation-title"), classroomAction("observation")].join(","),
  "teacher-note": [dialog("teacher-note-title"), classroomAction("teacher-note")].join(","),
  focus: [dialog("todays-focus-title"), classroomAction("focus")].join(","),
  documents: dialog("document-upload-title"),
  ptc: [dialog("asb-ptc-title"), dialog("generic-school-report-title")].join(","),
  report: [dialog("midyear-report-title"), dialog("generic-school-report-title")].join(","),
  "report-formats": dialog("school-report-formats-title"),
  settings: dialog("settings-title"),
  account: dialog("shared-account-title"),
  install: dialog("oasis-install-title"),
};

export type HeaderPanel = keyof typeof panelSelectors;

let cancelPendingEntrance: (() => void) | undefined;

export function animateHeaderEntrance(
  trigger: HTMLElement,
  target: HeaderPanel | { menuId: string } | { dialogId: string } | { floatingId: string }
) {
  cancelPendingEntrance?.();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches || typeof trigger.animate !== "function") return;

  const selector = typeof target === "string"
    ? panelSelectors[target]
    : `#${CSS.escape("menuId" in target ? target.menuId : "floatingId" in target ? target.floatingId : target.dialogId)}`;
  const isMenu = typeof target !== "string" && "menuId" in target;
  const isFloating = typeof target !== "string" && "floatingId" in target;
  const source = trigger.getBoundingClientRect();
  const sourceX = source.left + source.width / 2;
  const sourceY = isMenu ? source.bottom : source.top + source.height / 2;

  // Some tools mount in a portal or after client-side navigation.
  const observer = new MutationObserver(() => {
    const surface = Array.from(document.querySelectorAll<HTMLElement>(selector))
      .find((element) => element.getClientRects().length > 0);
    if (!surface) return;

    cleanup();
    if (reducedMotion.matches) return;

    const bounds = surface.getBoundingClientRect();
    if (isFloating) {
      const dx = sourceX - (bounds.left + bounds.width / 2);
      const dy = sourceY - (bounds.top + bounds.height / 2);
      surface.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: .35 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 325, easing: "cubic-bezier(.2,.7,.25,1)" },
      );
      return;
    }
    const x = sourceX - bounds.left;
    const y = sourceY - bounds.top;
    const origin = `${Math.max(0, Math.min(bounds.width, x))}px ${Math.max(0, Math.min(bounds.height, y))}px`;
    const offsetX = isMenu ? 0 : Math.max(-12, Math.min(12, x - bounds.width / 2));
    const offsetY = isMenu ? -5 : Math.max(-12, Math.min(12, y - bounds.height / 2));
    surface.animate(
      [
        { transformOrigin: origin, transform: `translate(${offsetX}px, ${offsetY}px) scale(0.96)`, opacity: 0.45 },
        { transformOrigin: origin, transform: "none", opacity: 1 },
      ],
      { duration: isMenu ? 150 : 220, easing: "cubic-bezier(0.2, 0.7, 0.25, 1)" }
    );
  });
  const timeout = window.setTimeout(cleanup, 5000);

  function cleanup() {
    window.clearTimeout(timeout);
    observer.disconnect();
    cancelPendingEntrance = undefined;
  }

  cancelPendingEntrance = cleanup;
  observer.observe(document.body, { childList: true, subtree: true });
}
