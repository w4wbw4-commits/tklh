import { useTranslation } from "react-i18next";
import type { Pair } from "@/design/store";

/** Planner texts: a pair is [Arabic, English]; `{x}` marks are filled from `vars`. */
export function usePt() {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true;
  const tx = (p: Pair, vars?: Record<string, string | number>) => { let s = p[ar ? 0 : 1]; if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v)); return s; };
  return { ar, tx, sar: ar ? "ر.س" : "SAR", dir: (ar ? "rtl" : "ltr") as "rtl" | "ltr" };
}
export type Tx = ReturnType<typeof usePt>["tx"];

/** Arabic or Persian digits typed by the customer become English digits; everything else is dropped. */
export const digits = (v: string) => v.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0)).replace(/\D/g, "");

/** A date in words with English digits, in the page language. */
export const longDate = (iso: string, ar: boolean) => iso ? new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${iso}T12:00:00`)) : "";
export const shortDate = (iso: string, ar: boolean) => iso ? new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${iso}T12:00:00`)) : "";

export function StepHead({ i, title, sub }: { i: number; title: string; sub?: string }) {
  return <header className="jx-sh"><span className="stamp ltr">{String(i + 1).padStart(2, "0")} / 04</span><h3>{title}</h3>{sub && <p>{sub}</p>}</header>;
}
