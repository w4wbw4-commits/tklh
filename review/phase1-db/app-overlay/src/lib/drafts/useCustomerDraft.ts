// Phase 1 isolated integration: autosave of the real Planning Wizard.
//  - every change is saved to this browser (guest drafts survive until sign-in)
//  - signed-in customers: debounced server save with optimistic version (migration 011);
//    a stale version comes back as "conflict" and is shown to the customer, never overwritten
//  - on sign-in the browser draft is reconciled with the account draft (ask when they differ)
// Autosave only writes customer_drafts. It never creates bookings, requests or orders.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createAutosaver, resolveDraft, type DraftPayload, type LocalDraft, type ServerDraft } from "./draftSync";
import { fetchServerDraft, saveServerDraft } from "./draftService";

const META_KEY = "tekillah_draft_sync"; // { baseVersion, clientRequestId }

type Meta = { baseVersion: number | null; clientRequestId: string };
const readMeta = (): Meta => {
  try { const m = JSON.parse(localStorage.getItem(META_KEY) ?? ""); if (m?.clientRequestId) return m; } catch { /* fresh */ }
  return { baseVersion: null, clientRequestId: crypto.randomUUID() };
};
const writeMeta = (m: Meta) => localStorage.setItem(META_KEY, JSON.stringify(m));

export type DraftConflict = { local: LocalDraft; server: ServerDraft };
export type DraftStatus = "idle" | "local" | "saving" | "saved" | "offline" | "conflict";

export function useCustomerDraft(opts: {
  readLocal: () => DraftPayload | null;
  writeLocal: (p: DraftPayload) => void;
  /** called when a draft from the account (another device) replaces what is on screen */
  onRestore?: (p: DraftPayload) => void;
  delayMs?: number;
}) {
  const optsRef = useRef(opts); optsRef.current = opts;
  const [signedIn, setSignedIn] = useState(false);
  const [conflict, setConflict] = useState<DraftConflict | null>(null);
  const [status, setStatus] = useState<DraftStatus>("idle");
  const meta = useRef<Meta>(readMeta());
  const conflictRef = useRef(false);
  const localStamp = (p: DraftPayload) => (typeof p.savedAt === "string" && p.savedAt) || new Date().toISOString();

  const push = useCallback(async (payload: DraftPayload) => {
    setStatus("saving");
    try {
      const r = await saveServerDraft(payload, meta.current.baseVersion);
      if (r.status === "conflict") {
        conflictRef.current = true;
        setConflict({ local: { payload, baseVersion: meta.current.baseVersion, clientUpdatedAt: localStamp(payload), clientRequestId: meta.current.clientRequestId }, server: r.draft });
        setStatus("conflict");
        return;
      }
      meta.current = { ...meta.current, baseVersion: r.draft.version }; writeMeta(meta.current);
      setStatus("saved");
    } catch { setStatus("offline"); } // the browser copy is still saved
  }, []);

  const saver = useRef(createAutosaver<DraftPayload>(push, opts.delayMs ?? 1500));

  useEffect(() => {
    const reconcile = async () => {
      const server = await fetchServerDraft();
      const lp = optsRef.current.readLocal();
      const local: LocalDraft | null = lp ? { payload: lp, clientUpdatedAt: localStamp(lp), ...meta.current } : null;
      const r = resolveDraft(local, server);
      if (r.kind === "use-server") {
        optsRef.current.writeLocal(r.draft.payload); optsRef.current.onRestore?.(r.draft.payload);
        meta.current = { ...meta.current, baseVersion: r.draft.version }; writeMeta(meta.current); setStatus("saved");
      }
      if (r.kind === "push-local") await push(r.draft.payload);
      if (r.kind === "ask-user") { conflictRef.current = true; setConflict({ local: r.local, server: r.server }); setStatus("conflict"); }
    };
    let wasIn = false;
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session);
      if (session && !wasIn) setTimeout(reconcile, 0);
      wasIn = !!session;
    });
    const s = saver.current;
    return () => { data.subscription.unsubscribe(); void s.flush(); };
  }, [push]);

  /** Call on every relevant wizard change. */
  const onDraftChange = useCallback((p: DraftPayload) => {
    optsRef.current.writeLocal(p);
    if (!signedIn) { setStatus("local"); return; }
    if (conflictRef.current) return; // the customer must choose first; nothing is overwritten
    saver.current.schedule(p);
  }, [signedIn]);

  /** User choice in the conflict dialog. Neither copy is discarded silently. */
  const resolveConflict = useCallback(async (keep: "this-device" | "other-device") => {
    if (!conflict) return;
    meta.current = { ...meta.current, baseVersion: conflict.server.version }; writeMeta(meta.current);
    conflictRef.current = false; setConflict(null);
    if (keep === "other-device") { optsRef.current.writeLocal(conflict.server.payload); optsRef.current.onRestore?.(conflict.server.payload); setStatus("saved"); }
    else await push(optsRef.current.readLocal() ?? conflict.local.payload);
  }, [conflict, push]);

  return { status, conflict, signedIn, onDraftChange, resolveConflict, flush: () => saver.current.flush(),
           clientRequestId: meta.current.clientRequestId };
}
