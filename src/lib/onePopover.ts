// R8: only one list, date picker or menu is open at a time across the site.
// Each opening announces itself; every other open one closes, except its own parents (a list inside a date window).
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";

const EVENT = "tklh:popover-open";
interface Opened { id: string; parents: string[] }
/** The ids of the open windows this one sits inside. */
export const PopChain = createContext<string[]>([]);

/** Should the window `self` close when `opened` opens? Not for itself, and not when the new one sits inside it. */
export const closesFor = (self: string, opened: Opened) => opened.id !== self && !opened.parents.includes(self);

export function useOnePopover(open: boolean | undefined, defaultOpen: boolean | undefined, onOpenChange?: (o: boolean) => void) {
  const id = useId(); const parents = useContext(PopChain);
  const [inner, setInner] = useState(!!defaultOpen); const isOpen = open ?? inner;
  const change = useCallback((o: boolean) => { if (open === undefined) setInner(o); onOpenChange?.(o); }, [open, onOpenChange]);
  const latest = useRef(change); latest.current = change;
  useEffect(() => {
    if (!isOpen) return;
    window.dispatchEvent(new CustomEvent<Opened>(EVENT, { detail: { id, parents } }));
    const other = (e: Event) => { if (closesFor(id, (e as CustomEvent<Opened>).detail)) latest.current(false); };
    window.addEventListener(EVENT, other); return () => window.removeEventListener(EVENT, other);
  }, [isOpen, id, parents]);
  const chain = useMemo(() => [...parents, id], [parents, id]);
  return { open: isOpen, change, chain };
}

/** Before a list or a calendar opens under `el`, move the page (or the scrolling window it sits in) up so `need` pixels are free below. */
export function ensureRoomBelow(el: Element | null | undefined, need: number) {
  if (!el || typeof window === "undefined") return;
  const short = need - (window.innerHeight - el.getBoundingClientRect().bottom); if (short <= 0) return;
  window.scrollTo({ top: window.scrollY, behavior: "auto" }); // stops a glide still in progress, so the room we make is kept
  let box: HTMLElement | null = el.parentElement;
  while (box && box !== document.body) { const o = getComputedStyle(box).overflowY; if ((o === "auto" || o === "scroll") && box.scrollHeight > box.clientHeight + 1) break; box = box.parentElement; }
  if (box && box !== document.body) box.scrollBy({ top: short, behavior: "auto" }); else window.scrollBy({ top: short, behavior: "auto" });
}
