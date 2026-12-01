import { L } from "@/i18n/bilingual";

// ---------------------------------------------------------------------------
// What a person sees when a save fails. Messages our own rules raise on
// purpose (e.g. "this day is already booked") are shown as written; anything
// else — database, network or storage internals — becomes a generic sentence
// so table names and technical details never reach the screen.
// ---------------------------------------------------------------------------
type MaybeError = { message?: string | null; code?: string | null } | null | undefined;

export const userMessage = (input: unknown): string => {
  const error = (typeof input === "object" ? input : null) as MaybeError;
  const generic = L("تعذر تنفيذ العملية. حاول مرة أخرى.", "Something went wrong. Please try again.");
  const message = error?.message?.trim();
  if (!message) return generic;
  const raisedByOurRules = error?.code === "P0001" || /[\u0600-\u06FF]/.test(message);
  return raisedByOurRules ? message.slice(0, 300) : generic;
};
