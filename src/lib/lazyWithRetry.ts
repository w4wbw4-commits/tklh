import { createElement, lazy, type ComponentType } from "react";

const FLAG = "tklh_chunk_reload";

/** A lazy page that can also be fetched ahead of time; once fetched it renders at once, with no loading state. */
export type Preloadable<P = any> = ComponentType<P> & { preload: () => Promise<unknown> };

/**
 * lazyWithRetry — guards lazy routes against stale chunk hashes after a deploy.
 * If the browser has an old index.html cached and requests a chunk filename that
 * no longer exists on the CDN, we hard-reload once to pick up the fresh manifest
 * instead of letting the app crash to a blank screen.
 * `preload()` fetches the chunk in the background (hover, touch, idle); a failed background fetch is silent.
 */
export const lazyWithRetry = <T extends { default: ComponentType<any> }>(
  factory: () => Promise<T>,
): Preloadable => {
  let ready: ComponentType<any> | null = null;
  let pending: Promise<T> | null = null;
  const load = () => (pending ??= factory().then((mod) => { ready = mod.default; return mod; }, (err) => { pending = null; throw err; }));
  const Lazy = lazy(async () => {
    try {
      const mod = await load();
      sessionStorage.removeItem(FLAG);
      return mod;
    } catch (err) {
      if (sessionStorage.getItem(FLAG) !== "1") {
        sessionStorage.setItem(FLAG, "1");
        window.location.reload();
        // Never resolve — keep the Suspense fallback until the reload happens.
        return new Promise<T>(() => {});
      }
      throw err;
    }
  });
  const Page = ((props: any) => createElement(ready ?? Lazy, props)) as Preloadable;
  Page.preload = () => load().catch(() => undefined);
  return Page;
};
