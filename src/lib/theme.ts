import { useSyncExternalStore } from "react";

/** Light/dark choice for the whole site. Follows the device until the visitor presses the button; `public/boot.js` applies the same rule before first paint. */
export const THEME_KEY = "tklh-theme";
export type Theme = "light" | "dark";

const listeners = new Set<() => void>();
const media = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null);

function saved(): Theme | null {
  try { const v = window.localStorage.getItem(THEME_KEY); return v === "dark" || v === "light" ? v : null; } catch { return null; }
}

export function resolveTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return saved() ?? (media()?.matches ? "dark" : "light");
}

function paint(theme: Theme) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.classList.toggle("dark", theme === "dark");
}

let current: Theme = "light";
let started = false;
function sync() { const next = resolveTheme(); paint(next); if (next !== current) { current = next; listeners.forEach(l => l()); } }

function start() {
  if (started || typeof window === "undefined") return;
  started = true; current = resolveTheme(); paint(current);
  media()?.addEventListener?.("change", sync);
  window.addEventListener("storage", e => { if (e.key === THEME_KEY || e.key === null) sync(); });
  // Paper is always printed light.
  window.addEventListener("beforeprint", () => paint("light"));
  window.addEventListener("afterprint", () => paint(current));
}

export function setTheme(theme: Theme) {
  start();
  try { window.localStorage.setItem(THEME_KEY, theme); } catch { /* private mode: the choice lasts for this visit */ }
  current = theme; paint(theme); listeners.forEach(l => l());
}

export function useTheme() {
  start();
  const theme = useSyncExternalStore<Theme>(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => current, () => "light");
  return { theme, dark: theme === "dark", setTheme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") };
}
