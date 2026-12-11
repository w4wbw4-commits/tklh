import { useTranslation } from "react-i18next";
import * as Icons from "lucide-react";
import type { Pair } from "@/design/store";

/** The model's two own drawings (planner-final.js A.ICONS); every other service icon is a lucide one. */
const OWN_ICONS: Record<string, JSX.Element> = {
  Perfume: <><path d="M9.5 2.5h5v3h-5z" /><path d="M11 5.5v2.5M13 5.5v2.5" /><rect x="6" y="8" width="12" height="13.5" rx="3.2" /><path d="M9.5 14.5h5" /></>,
  Bean: <><path d="M9.6 3.4c3.7-1.4 8.1 1.6 9.7 6.5 1.6 4.9-.3 9.4-4 10.8-3.7 1.4-8.1-1.6-9.7-6.5-1.6-4.9.3-9.4 4-10.8z" /><path d="M8.4 5.6c3 2 4 5.6 3 8.6s1 5.4 3.9 6" /></>,
  Pen: <><path d="M12 20h8" /><path d="M15.8 4.2a2 2 0 0 1 2.9 2.9L7.5 18.3 4 19.2l.9-3.5Z" /></>,
};
export function SvcIcon({ name, strokeWidth = 1.5 }: { name: string; strokeWidth?: number }) {
  if (OWN_ICONS[name]) return <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{OWN_ICONS[name]}</svg>;
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[name] ?? Icons.Sparkle;
  return <Icon strokeWidth={strokeWidth} aria-hidden="true" />;
}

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
