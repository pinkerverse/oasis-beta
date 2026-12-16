"use client";

import { useSyncExternalStore } from "react";

import { getAppearance, saveAppearance, subscribeToAppearance } from "@/lib/appearance";

export default function AppearanceToggle({ inMenu = false }: { inMenu?: boolean }) {
  const appearance = useSyncExternalStore(subscribeToAppearance, getAppearance, () => "light");
  const dark = appearance === "dark";

  return (
    <button
      type="button"
      role={inMenu ? "menuitemcheckbox" : "switch"}
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={() => saveAppearance(dark ? "light" : "dark")}
      className="relative isolate grid h-10 w-36 grid-cols-2 items-center rounded-full border border-slate-300 bg-slate-50 p-1 text-center text-xs font-semibold text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 left-1 -z-10 w-[calc(50%-0.25rem)] rounded-full bg-slate-900 transition-transform duration-200 motion-reduce:transition-none ${dark ? "translate-x-full" : ""}`}
      />
      <span aria-hidden="true" className={dark ? "" : "text-white"}>Light</span>
      <span aria-hidden="true" className={dark ? "text-white" : ""}>Dark</span>
    </button>
  );
}
