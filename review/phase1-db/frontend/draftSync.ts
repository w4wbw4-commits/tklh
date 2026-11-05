// STAGED CANDIDATE (Phase 1, Task D) — not imported by the app. Pure logic, no I/O.
// Target location after approval: src/domain/drafts/sync.ts

export type DraftPayload = Record<string, unknown> & { studio?: unknown };

export interface LocalDraft {
  payload: DraftPayload;
  clientUpdatedAt: string; // ISO
  /** server version this local copy was based on; null = never synced (guest draft) */
  baseVersion: number | null;
  /** one id per draft, reused on every submit retry so the server rejects duplicates */
  clientRequestId: string;
}

export interface ServerDraft {
  payload: DraftPayload;
  version: number;
  clientUpdatedAt: string;
}

export type Resolution =
  | { kind: "use-server"; draft: ServerDraft }
  | { kind: "push-local"; draft: LocalDraft }
  | { kind: "nothing" }
  | { kind: "ask-user"; local: LocalDraft; server: ServerDraft };

const isEmpty = (p: DraftPayload | undefined | null) => !p || Object.keys(p).length === 0;
const same = (a: DraftPayload, b: DraftPayload) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Decide what to do when a signed-in customer opens the app (or right after login,
 * when a guest draft may exist in this browser).
 *  - only one side has content           -> use that side
 *  - both equal                          -> use server (it carries the version)
 *  - local already synced, unchanged base -> local edits since last sync win (push)
 *  - guest draft + different server draft -> ask the user; never silently discard either
 */
export function resolveDraft(local: LocalDraft | null, server: ServerDraft | null): Resolution {
  const hasLocal = !!local && !isEmpty(local.payload);
  const hasServer = !!server && !isEmpty(server.payload);
  if (!hasLocal && !hasServer) return { kind: "nothing" };
  if (!hasLocal) return { kind: "use-server", draft: server! };
  if (!hasServer) return { kind: "push-local", draft: local! };
  if (same(local!.payload, server!.payload)) return { kind: "use-server", draft: server! };
  if (local!.baseVersion !== null && local!.baseVersion === server!.version) {
    return { kind: "push-local", draft: local! };
  }
  return { kind: "ask-user", local: local!, server: server! };
}

/** Debounced autosave: coalesces rapid edits, never runs two saves at once, keeps the latest. */
export function createAutosaver<T>(save: (value: T) => Promise<void>, delayMs = 1500) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { v: T } | null = null;
  let inFlight: Promise<void> | null = null;

  const run = async () => {
    timer = null;
    if (inFlight || !pending) return;
    const { v } = pending;
    pending = null;
    inFlight = save(v).finally(() => {
      inFlight = null;
      if (pending && !timer) timer = setTimeout(run, delayMs);
    });
    await inFlight;
  };

  return {
    schedule(value: T) {
      pending = { v: value };
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, delayMs);
    },
    async flush() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (inFlight) await inFlight;
      if (pending) await run();
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null; pending = null;
    },
  };
}
