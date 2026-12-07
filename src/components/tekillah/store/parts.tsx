import { useTranslation } from "react-i18next";
import { num } from "@/lib/tklhPackages";
import type { Pair } from "@/design/store";

/** Language helpers for the store: Arabic or English text, direction and the currency label. */
export function useTx() {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true;
  return { ar, tx: (a: string, e: string) => (ar ? a : e), p: (pair: Pair) => pair[ar ? 0 : 1], sar: ar ? "ر.س" : "SAR", dir: (ar ? "rtl" : "ltr") as "rtl" | "ltr" };
}
/** A price as the approved model writes it: the number, then the riyal sign (read aloud as the currency name). */
export function Money({ n }: { n: number }) { const { ar } = useTx(); return <><span className="ltr">{num(n)}</span> <span className="sar" role="img" aria-label={ar ? "ريال" : "SAR"}>{"\u20C1"}</span></>; }

/** The model's own line icons for the seven services (24px grid, drawn with the current colour). */
const CAT_ICONS = {
  venue: <path d="M3 20h18M5 20V10l7-5 7 5v10M10 20v-5h4v5M8 12h1M15 12h1" />,
  decor: <path d="M12 12c-2.5-3.5-6-3-6 0s3.5 3.5 6 0Zm0 0c2.5-3.5 6-3 6 0s-3.5 3.5-6 0Zm0 0c-3.5-2.5-3-6 0-6s3.5 3.5 0 6Zm0 0c-3.5 2.5-3 6 0 6s3.5-3.5 0-6Z" />,
  hosp: <path d="M7 20h9M8 20c-1.5-1.5-2-4-1.2-7h8.4c.8 3 .3 5.5-1.2 7M6.8 13 8 8h6.5l1.2 5M10 8V6.5a1.5 1.5 0 0 1 3 0V8" />,
  dinner: <><circle cx="12" cy="13" r="6" /><circle cx="12" cy="13" r="3.2" /><path d="M3 4v5a1.5 1.5 0 0 0 3 0V4M4.5 9v11M20.5 4c-1.6 1-2 3-2 5v3h2V4Zm0 8v8" /></>,
  photo: <><path d="M4 8h3l1.5-2h7L17 8h3v11H4Z" /><circle cx="12" cy="13" r="3.5" /></>,
  band: <><ellipse cx="12" cy="8" rx="7" ry="2.5" /><path d="M5 8v8c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V8" /></>,
  car: <path d="M4 16v-3l2-5h12l2 5v3M4 16h16v2H4zM7 16v2M17 16v2" />,
};
export function CatIcon({ cat, className }: { cat: keyof typeof CAT_ICONS; className?: string }) { return <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>{CAT_ICONS[cat]}</svg>; }

export function Step({ label, value, min = 1, max = 9999, step = 1, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (n: number) => void }) {
  const { tx } = useTx();
  return <span className="step" role="group" aria-label={label}>
    <button type="button" aria-label={tx(`زيادة ${label}`, `Increase ${label}`)} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    <output aria-live="polite">{num(value)}</output>
    <button type="button" aria-label={tx(`تقليل ${label}`, `Decrease ${label}`)} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
  </span>;
}

/** The model's own hospitality drawings (60px grid): the dallah, the cup and the tray. */
const HOSP_ART = {
  dalla: <path d="M20 44h20M22 44c-2-4-3-9-2-14h20c1 5 0 10-2 14M21 30l3-9h12l3 9M27 21v-4a3 3 0 0 1 6 0v4M40 33c5-1 9-5 10-11l-6-1" />,
  cup: <path d="M18 26h20v6a10 10 0 0 1-20 0ZM38 28h3a4 4 0 0 1 0 8h-4M16 46h24M24 20c0-3 3-3 3-6M31 20c0-3 3-3 3-6" />,
  tray: <path d="M10 40h40M14 40c0-10 7-17 16-17s16 7 16 17M30 23v-4M27 19h6M18 46h24" />,
};
export type HospArtId = keyof typeof HOSP_ART;
export function HospArt({ art }: { art: HospArtId }) { return <svg viewBox="0 0 60 60" aria-hidden="true">{HOSP_ART[art]}</svg>; }

/** Where a real photo is still missing: dark olive with the official chair mark (never a drawn chair), the service name and an optional note. */
export function NoPhoto({ title, sub, note, small }: { title: string; sub?: string; note?: string; small?: boolean }) {
  return <span className={`tk-np${small ? " sm" : ""}`}><i aria-hidden="true" /><b>{title}</b>{sub && <em>{sub}</em>}{note && <small>{note}</small>}</span>;
}

/** The model's line icons for what a package holds (24px grid). */
const LINE_SVG = {
  hall: <path d="M3 20h18M5 20V10l7-5 7 5v10M10 20v-5h4v5M8 12h1M15 12h1" />,
  decor: <><path d="M12 12c-2.5-3.5-6-3-6 0s3.5 3.5 6 0Zm0 0c2.5-3.5 6-3 6 0s-3.5 3.5-6 0Zm0 0c-3.5-2.5-3-6 0-6s3.5 3.5 0 6Zm0 0c-3.5 2.5-3 6 0 6s3.5-3.5 0-6Z" /><circle cx="12" cy="12" r="1.3" /></>,
  dinner: <><circle cx="12" cy="13" r="6" /><circle cx="12" cy="13" r="3.2" /><path d="M3 4v5a1.5 1.5 0 0 0 3 0V4M4.5 9v11M20.5 4c-1.6 1-2 3-2 5v3h2V4Zm0 8v8" /></>,
  hosp: <path d="M7 20h9M8 20c-1.5-1.5-2-4-1.2-7h8.4c.8 3 .3 5.5-1.2 7M6.8 13 8 8h6.5l1.2 5M10 8V6.5a1.5 1.5 0 0 1 3 0V8M15.2 10.5l3-1.5 1.3 1.2-3.8 3.3" />,
  photo: <><path d="M4 8h3l1.5-2h7L17 8h3v11H4Z" /><circle cx="12" cy="13" r="3.5" /></>,
  band: <><ellipse cx="12" cy="8" rx="7" ry="2.5" /><path d="M5 8v8c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V8M8 4l3 4M16 4l-3 4" /></>,
  sound: <><rect x="6" y="3" width="12" height="18" rx="2" /><circle cx="12" cy="14" r="3.2" /><circle cx="12" cy="7.5" r="1.4" /></>,
  car: <><path d="M4 16v-3l2-5h12l2 5v3M4 16h16v2H4zM7 16v2M17 16v2" /><circle cx="7.5" cy="13.5" r="1" /><circle cx="16.5" cy="13.5" r="1" /></>,
  oud: <path d="M7 13h10l-1.5 5h-7ZM9 18l-1 3M15 18l1 3M8 13c0-1.5 1.8-2.5 4-2.5s4 1 4 2.5M12 8c-1.2-1.3-.3-2.5.6-3.4.8-.8.4-1.8-.2-2.6M14.8 8.5c-.8-.9-.2-1.7.4-2.3" />,
};
const LINE_OF: Record<string, keyof typeof LINE_SVG> = { "المكان": "hall", "التنسيق": "decor", "الضيافة": "hosp", "العشاء": "dinner", "التصوير": "photo", "الفرقة": "band", "سيارة العريس": "car", "البخور والعود": "oud", "الزفة": "photo", "المحتوى": "photo", "الصوت": "sound" };
/** Icon for a package line by its Arabic label (the stored label, whatever language is shown); unknown labels get none. */
export function LineIcon({ label }: { label: string }) { const k = LINE_OF[label]; return k ? <svg viewBox="0 0 24 24" aria-hidden="true">{LINE_SVG[k]}</svg> : null; }
export const hasLineIcon = (label: string) => label in LINE_OF;
