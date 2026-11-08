import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { frameSrc, type FrameData, type ReplacePair } from "@/lib/invitations/reference";

export interface FrameField { key: string; orig: string; tag: string }
export interface ReferenceFrameHandle {
  setTexts: (texts: Record<string, string>, replace: ReplacePair[]) => void;
}

interface Props {
  templateId: string;
  /** read once when the page (re)loads */
  data: FrameData;
  /** changing it reloads the design (date, music, reply settings…) */
  reloadKey?: string;
  guestName?: string;
  editOn?: boolean;
  className?: string;
  title?: string;
  onFields?: (fields: FrameField[]) => void;
  onPick?: (keys: string[]) => void;
  onStale?: () => void;
  onRsvp?: (response: Record<string, unknown>) => { ok: boolean; message?: string };
}

/** Shows one imported design exactly as made, inside its own page. */
export const ReferenceFrame = forwardRef<ReferenceFrameHandle, Props>(function ReferenceFrame(
  { templateId, data, reloadKey, guestName, editOn = false, className, title = "Invitation", onFields, onPick, onStale, onRsvp },
  ref,
) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ data, onFields, onPick, onStale, onRsvp, editOn });
  latest.current = { data, onFields, onPick, onStale, onRsvp, editOn };

  const send = useCallback((msg: unknown) => {
    frame.current?.contentWindow?.postMessage(msg, window.location.origin);
  }, []);

  useImperativeHandle(ref, () => ({
    setTexts: (texts, replace) => send({ type: "tk-texts", texts, replace }),
  }), [send]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { type?: string; [k: string]: unknown };
      const h = latest.current;
      if (d?.type === "tk-ready") {
        h.onFields?.((d.fields as FrameField[]) ?? []);
        send({ type: "tk-edit", on: h.editOn });
      } else if (d?.type === "tk-pick") h.onPick?.((d.keys as string[]) ?? []);
      else if (d?.type === "tk-stale") h.onStale?.();
      else if (d?.type === "tk-rsvp") {
        const res = h.onRsvp ? h.onRsvp((d.response as Record<string, unknown>) ?? {}) : { ok: true };
        send({ type: "tk-rsvp-result", id: d.id, ok: res.ok, message: res.message });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send]);

  useEffect(() => { send({ type: "tk-edit", on: editOn }); }, [editOn, send]);

  // The page reads its data once; build the address only when a reload is wanted.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const src = useRefMemo(() => frameSrc(templateId, latest.current.data, guestName), [templateId, reloadKey, guestName]);

  return (
    <iframe
      ref={frame}
      key={src}
      src={src}
      title={title}
      className={className}
      allow="autoplay; fullscreen; web-share"
      style={{ border: 0, width: "100%", height: "100%", display: "block", background: "transparent" }}
    />
  );
});

/** memo that recomputes only when deps change (like useMemo, kept explicit). */
function useRefMemo<T>(fn: () => T, deps: unknown[]): T {
  const store = useRef<{ deps: unknown[]; value: T } | null>(null);
  if (!store.current || deps.some((d, i) => !Object.is(d, store.current!.deps[i]))) {
    store.current = { deps, value: fn() };
  }
  return store.current.value;
}
