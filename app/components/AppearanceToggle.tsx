"use client";

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { getAppearance, saveAppearance, subscribeToAppearance } from "@/lib/appearance";

let activeReveal: {
  theme: ReturnType<typeof getAppearance>;
  transition: ViewTransition;
  clear: () => void;
} | null = null;

function toggleAppearance(button: HTMLButtonElement) {
  const theme = (activeReveal?.theme ?? getAppearance()) === "dark" ? "light" : "dark";

  if (activeReveal) {
    activeReveal.transition.skipTransition();
    activeReveal.clear();
    saveAppearance(theme);
    return;
  }

  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    saveAppearance(theme);
    return;
  }

  const root = document.documentElement;
  const bounds = button.getBoundingClientRect();
  const x = bounds.left + bounds.width * (theme === "dark" ? 0.75 : 0.25);
  const y = bounds.top + bounds.height / 2;
  // Let the feathered edge travel past the last corner before removing the snapshots.
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 32;
  root.style.setProperty("--oasis-ink-x", `${x}px`);
  root.style.setProperty("--oasis-ink-y", `${y}px`);
  root.style.setProperty("--oasis-ink-radius", `${Math.ceil(radius)}px`);
  root.style.setProperty("--oasis-ink-drift-x", `${innerWidth / 2 - x}px`);
  root.style.setProperty("--oasis-ink-drift-y", `${innerHeight / 2 - y}px`);
  root.dataset.appearanceReveal = "";
  button.dataset.appearanceReveal = "";

  const transition = document.startViewTransition(() => {
    if (activeReveal?.transition === transition) flushSync(() => saveAppearance(theme));
  });

  function clear() {
    if (activeReveal?.transition !== transition) return;
    activeReveal = null;
    delete root.dataset.appearanceReveal;
    delete button.dataset.appearanceReveal;
    root.style.removeProperty("--oasis-ink-x");
    root.style.removeProperty("--oasis-ink-y");
    root.style.removeProperty("--oasis-ink-radius");
    root.style.removeProperty("--oasis-ink-drift-x");
    root.style.removeProperty("--oasis-ink-drift-y");
  }

  activeReveal = { theme, transition, clear };
  // Hidden tabs and interrupted transitions can skip the animation.
  void transition.ready.catch(() => {});
  void transition.finished.then(clear, clear);
}

export default function AppearanceToggle({ inMenu = false }: { inMenu?: boolean }) {
  const appearance = useSyncExternalStore(subscribeToAppearance, getAppearance, () => "light");
  const dark = appearance === "dark";

  return (
    <button
      type="button"
      role={inMenu ? "menuitemcheckbox" : "switch"}
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={(event) => toggleAppearance(event.currentTarget)}
      className="oasis-appearance-toggle relative isolate grid h-10 w-36 grid-cols-2 items-center rounded-full border border-slate-300 bg-slate-50 p-1 text-center text-xs font-semibold text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
    >
      <span
        aria-hidden="true"
        className={`oasis-appearance-thumb absolute inset-y-1 left-1 -z-10 w-[calc(50%-0.25rem)] rounded-full bg-slate-900 motion-safe:transition-transform motion-safe:duration-200 ${dark ? "translate-x-full" : ""}`}
      />
      <span aria-hidden="true" className="oasis-appearance-labels col-span-2 grid grid-cols-2">
        <span className={dark ? "" : "text-white"}>Light</span>
        <span className={dark ? "text-white" : ""}>Dark</span>
      </span>
    </button>
  );
}
