import { useLayoutEffect, useState, type ReactNode } from "react";
import { unstable_HistoryRouter as HistoryRouter, useLocation } from "react-router-dom";
import { createBrowserHistory, type History } from "@remix-run/router";

type Listener = Parameters<History["listen"]>[0];
import { prefetchPath } from "@/lib/prefetch";
import "@/styles/transitions.css";

/**
 * R7 page changes: the header stays in place and the page content cross-fades (about 180 ms) through the
 * View Transitions API. Browsers without it, and visitors who prefer reduced motion, get a plain switch.
 * The new page's code is awaited briefly first, so the fade never lands on an empty loading state.
 */
type Doc = Document & { startViewTransition?: (cb: () => Promise<void> | void) => { finished: Promise<void> } };
const WAIT_MS = 250;
let committed: (() => void) | null = null;

function transitioningHistory(): History {
  const base = createBrowserHistory({ v5Compat: true });
  const history: History = Object.create(base);
  let serial = 0; let last = base.location.pathname;
  history.listen = (fn: Listener) => base.listen((update) => {
    const id = ++serial; const path = update.location.pathname; const samePage = path === last; last = path;
    const doc = document as Doc;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (samePage || still || !doc.startViewTransition || document.visibilityState !== "visible") { fn(update); return; }
    const ready = Promise.race([prefetchPath(path).catch(() => undefined), new Promise((r) => setTimeout(r, WAIT_MS))]);
    void ready.then(() => {
      if (id !== serial) return; // a newer navigation took over; it applies the final state itself
      try {
        doc.startViewTransition!(() => new Promise<void>((done) => {
          committed = done; fn(update);
          setTimeout(done, 400); // never hold the old picture if the commit signal is missed
        })).finished.catch(() => undefined);
      } catch { fn(update); }
    });
  });
  return history;
}

/** Tells the running transition that React has put the new page on screen. */
function Commit() {
  const { key } = useLocation();
  useLayoutEffect(() => { const done = committed; committed = null; done?.(); }, [key]);
  return null;
}

export function TransitionRouter({ children }: { children: ReactNode }) {
  const [history] = useState(transitioningHistory);
  return <HistoryRouter history={history as never}><Commit />{children}</HistoryRouter>;
}
