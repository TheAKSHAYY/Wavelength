import { useSyncExternalStore } from "react";

type Theme = "dark" | "light";
const key = "wavelength_theme";
const changed = "wavelength:theme";

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f4efe7" : "#111110");
  window.dispatchEvent(new Event(changed));
}

export function setTheme(theme: Theme) {
  apply(theme);
  try {
    localStorage.setItem(key, theme);
  } catch {
    // Keep the theme for this tab when storage is unavailable.
  }
}

function subscribe(notify: () => void) {
  function sync(event: StorageEvent) {
    if (event.key === key || event.key === null) apply(event.newValue === "light" ? "light" : "dark");
  }
  window.addEventListener(changed, notify);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener("storage", sync);
  };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"));
}
