export const appearanceOptions = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Use device setting" },
] as const;

export type Appearance = (typeof appearanceOptions)[number]["value"];

const storageKey = "oasis-appearance";
const changeEvent = "oasis:appearance-change";
const deviceQuery = "(prefers-color-scheme: dark)";

export function getAppearance(): Appearance {
  const value = document.documentElement.dataset.oasisAppearance;
  return value === "dark" || value === "system" ? value : "light";
}

export function subscribeToAppearance(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  return () => window.removeEventListener(changeEvent, listener);
}

export function saveAppearance(value: Appearance) {
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // The preference still works for the current page when storage is unavailable.
  }
  const { dataset } = document.documentElement;
  dataset.oasisAppearance = value;
  dataset.oasisTheme = value === "system"
    ? (matchMedia(deviceQuery).matches ? "dark" : "light")
    : value;
  window.dispatchEvent(new Event(changeEvent));
}

// Run in the head so a saved dark preference applies before the first paint.
export const appearanceScript = `
(() => {
  const key = "${storageKey}";
  const device = matchMedia("${deviceQuery}");
  const { dataset } = document.documentElement;

  function syncBrowserColor() {
    const theme = document.querySelector('meta[name="theme-color"]');
    if (theme) theme.content = dataset.oasisTheme === "dark" ? "#0e1727" : "#093076";
  }

  function applyTheme() {
    const choice = dataset.oasisAppearance;
    dataset.oasisTheme = choice === "dark" || (choice === "system" && device.matches)
      ? "dark" : "light";
    window.dispatchEvent(new Event("${changeEvent}"));
  }

  function restorePreference() {
    let saved;
    try { saved = localStorage.getItem(key); } catch {}
    dataset.oasisAppearance = saved === "dark" || saved === "system" ? saved : "light";
    applyTheme();
  }

  window.addEventListener("${changeEvent}", syncBrowserColor);
  document.addEventListener("DOMContentLoaded", syncBrowserColor, { once: true });
  restorePreference();
  device.addEventListener("change", applyTheme);
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) restorePreference();
  });
})();
`;
