// R7: loads the next likely page in the background. Routes register their lazy pages once;
// a link under the pointer or finger, or an idle homepage, fetches the page's code before the click.
import { isValidElement, type ReactNode } from "react";
import { matchPath } from "react-router-dom";

type Loader = () => Promise<unknown>;
const table: { path: string; load: Loader[] }[] = [];

const loadersIn = (node: ReactNode, out: Loader[] = []): Loader[] => {
  if (Array.isArray(node)) node.forEach((n) => loadersIn(n, out));
  else if (isValidElement(node)) {
    const pre = (node.type as { preload?: Loader }).preload;
    if (typeof pre === "function") out.push(pre);
    loadersIn((node.props as { children?: ReactNode }).children, out);
  }
  return out;
};

/** Reads `<Route path element>` elements (nested ones too) and remembers which lazy pages each path needs. */
export function registerRoutes(routes: ReactNode, base = "") {
  const list = Array.isArray(routes) ? routes : [routes];
  for (const r of list) {
    if (!isValidElement(r)) continue;
    const p = r.props as { path?: string; index?: boolean; element?: ReactNode; children?: ReactNode };
    const path = p.path ? (p.path.startsWith("/") ? p.path : `${base.replace(/\/$/, "")}/${p.path}`) : base;
    const load = loadersIn(p.element);
    if (load.length && path && path !== "*") table.push({ path, load });
    if (p.children) registerRoutes(p.children, path);
  }
}

/** Fetches the code of the page at `pathname`; resolves when it is ready (or at once when nothing is lazy there). */
export function prefetchPath(pathname: string): Promise<unknown> {
  const jobs = table.filter((t) => matchPath({ path: t.path, end: false }, pathname) && (t.path !== "/" || pathname === "/")).flatMap((t) => t.load.map((l) => l()));
  return Promise.all(jobs);
}

const saving = () => { const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c && (c.saveData || /2g/.test(c.effectiveType ?? "")); };

/** Hover, keyboard focus or touch on an in-site link starts loading its page. */
export function watchLinks() {
  const seen = new Set<string>();
  const on = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.target === "_blank" || a.origin !== location.origin || a.pathname === location.pathname || seen.has(a.pathname)) return;
    seen.add(a.pathname); void prefetchPath(a.pathname);
  };
  const opts = { capture: true, passive: true } as const;
  document.addEventListener("pointerover", on, opts); document.addEventListener("touchstart", on, opts); document.addEventListener("focusin", on, opts);
  return () => { document.removeEventListener("pointerover", on, opts); document.removeEventListener("touchstart", on, opts); document.removeEventListener("focusin", on, opts); };
}

/** After the homepage is idle: the planner and the store, the two places a visitor goes next. Skipped on data-saver or very slow links. */
export function prefetchWhenIdle() {
  if (saving()) return () => undefined;
  const run = () => {
    void prefetchPath("/planner").then(() => import("@/components/tekillah/PlanningWizard")).catch(() => undefined);
    void import("@/components/tekillah/store/StoreSheet").catch(() => undefined);
    void import("@/components/tekillah/store/OrderDrawer").catch(() => undefined);
  };
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  // wait for the page's own loading to finish, then for a quiet moment
  let idle = 0; const timer = window.setTimeout(() => { idle = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 4000 }) : window.setTimeout(run, 1500); }, 2500);
  return () => { clearTimeout(timer); if (idle) (w.cancelIdleCallback ?? clearTimeout)(idle); };
}
