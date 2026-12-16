"use client";

import { useSyncExternalStore } from "react";
import {
  appearanceOptions,
  getAppearance,
  saveAppearance,
  subscribeToAppearance,
  type Appearance,
} from "@/lib/appearance";

export default function AppearanceSelect() {
  const appearance = useSyncExternalStore(subscribeToAppearance, getAppearance, () => "light");

  return (
    <label className="flex items-center gap-2">
      <span>Appearance</span>
      <select
        value={appearance}
        onChange={(event) => saveAppearance(event.target.value as Appearance)}
        className="min-h-10 rounded-xl border border-slate-300 bg-white py-1.5 pl-3 text-sm font-medium text-slate-700"
      >
        {appearanceOptions.map(({ value, label }) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
    </label>
  );
}
