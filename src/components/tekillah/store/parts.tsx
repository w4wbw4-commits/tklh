import { useTranslation } from "react-i18next";
import { num } from "@/lib/tklhPackages";
import type { Pair } from "@/design/store";

/** Language helpers for the store: Arabic or English text, direction and the currency label. */
export function useTx() {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true;
  return { ar, tx: (a: string, e: string) => (ar ? a : e), p: (pair: Pair) => pair[ar ? 0 : 1], sar: ar ? "ر.س" : "SAR", dir: (ar ? "rtl" : "ltr") as "rtl" | "ltr" };
}
export function Money({ n }: { n: number }) { const { sar } = useTx(); return <>{num(n)} <small className="sar">{sar}</small></>; }

export function Step({ label, value, min = 1, max = 9999, step = 1, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (n: number) => void }) {
  const { tx } = useTx();
  return <span className="step" role="group" aria-label={label}>
    <button type="button" aria-label={tx(`زيادة ${label}`, `Increase ${label}`)} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    <output aria-live="polite">{num(value)}</output>
    <button type="button" aria-label={tx(`تقليل ${label}`, `Decrease ${label}`)} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
  </span>;
}
