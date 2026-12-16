type Appearance = "light" | "dark";

const storageKey = "oasis-appearance";
const changeEvent = "oasis:appearance-change";
const deviceQuery = "(prefers-color-scheme: dark)";

export function getAppearance(): Appearance {
  return document.documentElement.dataset.oasisTheme === "dark" ? "dark" : "light";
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
  document.documentElement.dataset.oasisTheme = value;
  window.dispatchEvent(new Event(changeEvent));
}

// Run in the head so a saved dark preference applies before the first paint.
export const appearanceScript = `
(() => {
  const key = "${storageKey}";
  const { dataset } = document.documentElement;

  function syncBrowserColor() {
    const theme = document.querySelector('meta[name="theme-color"]');
    if (theme) theme.content = dataset.oasisTheme === "dark" ? "#0e1727" : "#093076";
  }

  function restorePreference() {
    let saved;
    try {
      saved = localStorage.getItem(key);
      if (saved === "system") {
        saved = matchMedia("${deviceQuery}").matches ? "dark" : "light";
        localStorage.setItem(key, saved);
      }
    } catch {}
    dataset.oasisTheme = saved === "dark" ? "dark" : "light";
    window.dispatchEvent(new Event("${changeEvent}"));
  }

  window.addEventListener("${changeEvent}", syncBrowserColor);
  document.addEventListener("DOMContentLoaded", syncBrowserColor, { once: true });
  restorePreference();
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) restorePreference();
  });
})();
`;
