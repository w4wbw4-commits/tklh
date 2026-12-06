/**
 * Scroll the page to a section, clear of the fixed header.
 * The target is re-measured for a moment after the jump because sections above
 * it load late and change height; any press, wheel, touch or key stops that
 * follow-up at once, so the visitor always keeps control.
 */
const HEADER_OFFSET = 80;
let stop: (() => void) | null = null;

export function cancelSectionScroll() { stop?.(); stop = null; }

export function scrollToSection(id: string, offset = HEADER_OFFSET): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  cancelSectionScroll();
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const overlay = document.documentElement.hasAttribute("data-overlay-open");
  const top = () => Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
  window.scrollTo({ top: top(), behavior: reduce || overlay ? "auto" : "smooth" });

  let live = true; let frames = 0; let last = top(); let settled = 0;
  const events = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
  const end = () => { live = false; events.forEach(n => window.removeEventListener(n, end, true)); if (stop === end) stop = null; };
  events.forEach(n => window.addEventListener(n, end, { capture: true, passive: true }));
  stop = end;
  const follow = () => {
    if (!live) return;
    const want = top();
    // Correct only when the section itself moved (late content above it), never fight the glide.
    if (Math.abs(want - last) > 2) { last = want; settled = 0; window.scrollTo({ top: want, behavior: "auto" }); }
    else if (Math.abs(window.scrollY - want) < 2) settled++;
    if (++frames > 180 || settled > 20) return end();
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
  return true;
}

/** Open the section named in the address (for links such as /#tklh-packages). */
export function scrollToHashSection() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (id) scrollToSection(id);
}
