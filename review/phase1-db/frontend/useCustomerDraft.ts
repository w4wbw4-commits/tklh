// STAGED CANDIDATE (Phase 1, Task D) — not imported by the app. Target: src/hooks/useCustomerDraft.ts
// Wraps the existing browser draft (pendingPlan, unchanged) with server sync for signed-in customers.
// Studio V2 selections ride inside the payload untouched (payload.studio / selections.design).
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createAutosaver, resolveDraft, type DraftPayload, type LocalDraft, type ServerDraft } from "./draftSync";
import { fetchServerDraft, saveServerDraft } from "./draftService";

const META_KEY = "tekillah_draft_sync"; // { baseVersion, clientRequestId } — next to the existing draft key

type Meta = { baseVersion: number | null; clientRequestId: string };
const readMeta = (): Meta => {
  try { const m = JSON.parse(localStorage.getItem(META_KEY) ?? ""); if (m?.clientRequestId) return m; } catch { /* fresh */ }
  return { baseVersion: null, clientRequestId: crypto.randomUUID() };
};
const writeMeta = (m: Meta) => localStorage.setItem(META_KEY, JSON.stringify(m));

export type DraftConflict = { local: LocalDraft; server: ServerDraft };

export function useCustomerDraft(opts: {
  readLocal: () => DraftPayload | null;          // e.g. () => loadPendingPlan()
  writeLocal: (p: DraftPayload) => void;         // e.g. savePendingPlan
}) {
  const { readLocal, writeLocal } = opts;
  const [signedIn, setSignedIn] = useState(false);
  const [conflict, setConflict] = useState<DraftConflict | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "offline">("idle");
  const meta = useRef<Meta>(readMeta());

  const push = useCallback(async (payload: DraftPayload) => {
    setStatus("saving");
    try {
      const r = await saveServerDraft(payload, meta.current.baseVersion);
      if (r.status === "conflict") {
        setConflict({ local: { payload, baseVersion: meta.current.baseVersion, clientUpdatedAt: new Date().toISOString(), clientRequestId: meta.current.clientRequestId }, server: r.draft });
        setStatus("idle");
        return;
      }
      meta.current = { ...meta.current, baseVersion: r.draft.version }; writeMeta(meta.current);
      setStatus("saved");
    } catch { setStatus("offline"); } // the browser copy is still saved locally
  }, []);

  const saver = useRef(createAutosaver<DraftPayload>(push, 1500));

  // On sign-in (or load while signed in): reconcile browser draft (incl. guest draft) with the account.
  useEffect(() => {
    const reconcile = async () => {
      const server = await fetchServerDraft();
      const lp = readLocal();
      const local: LocalDraft | null = lp ? { payload: lp, clientUpdatedAt: new Date().toISOString(), ...meta.current } : null;
      const r = resolveDraft(local, server);
      if (r.kind === "use-server") { writeLocal(r.draft.payload); meta.current = { ...meta.current, baseVersion: r.draft.version }; writeMeta(meta.current); }
      if (r.kind === "push-local") await push(r.draft.payload);
      if (r.kind === "ask-user") setConflict({ local: r.local, server: r.server });
    };
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session);
      if (session) setTimeout(reconcile, 0);
    });
    return () => { data.subscription.unsubscribe(); saver.current.cancel(); };
  }, [push, readLocal, writeLocal]);

  /** Call on every draft change; the existing local save keeps running as before. */
  const onDraftChange = useCallback((p: DraftPayload) => { if (signedIn && !conflict) saver.current.schedule(p); }, [signedIn, conflict]);

  /** User choice in the conflict dialog. Neither copy is discarded silently. */
  const resolveConflict = useCallback(async (keep: "this-device" | "other-device") => {
    if (!conflict) return;
    meta.current = { ...meta.current, baseVersion: conflict.server.version }; writeMeta(meta.current);
    if (keep === "other-device") writeLocal(conflict.server.payload);
    setConflict(null);
    if (keep === "this-device") await push(conflict.local.payload);
  }, [conflict, push, writeLocal]);

  return { status, conflict, onDraftChange, resolveConflict, flush: () => saver.current.flush(),
           clientRequestId: meta.current.clientRequestId };
}
