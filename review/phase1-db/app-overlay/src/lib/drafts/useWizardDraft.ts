// Phase 1 isolated: connects the Planning Wizard state to the draft autosave.
// Restores the browser draft once on mount (guest or signed-in), then saves after real changes only.
import { useEffect, useRef } from "react";
import { useCustomerDraft } from "./useCustomerDraft";
import { asPayload, buildDraft, draftContent, parseDraft, readLocalDraft, writeLocalDraft,
         type PackageSnapshot, type WizardAnswers, type WizardDraft } from "./wizardDraft";

export function useWizardDraft(args: {
  wizard: WizardAnswers; pkg: PackageSnapshot | null;
  apply: (d: WizardDraft) => void;
}) {
  const applyRef = useRef(args.apply); applyRef.current = args.apply;
  const last = useRef<string | null>(null);
  const hydrated = useRef(false);
  const primed = useRef(false);

  const restore = (d: WizardDraft | null) => { if (!d) return; last.current = draftContent(d); applyRef.current(d); };
  const draft = useCustomerDraft({
    readLocal: () => { const d = readLocalDraft(); return d ? asPayload(d) : null; },
    writeLocal: (p) => { const d = parseDraft(p); if (d) writeLocalDraft(d); },
    onRestore: (p) => restore(parseDraft(p)),
  });

  // one-time restore of this browser's draft (survives reloads and guest -> sign-in)
  useEffect(() => { restore(readLocalDraft()); hydrated.current = true; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { onDraftChange } = draft;
  useEffect(() => {
    if (!hydrated.current) return;
    const d = buildDraft(args.wizard, args.pkg);
    const c = draftContent(d);
    // first run (same commit as the restore): never save the pre-restore blank state
    if (!primed.current) { primed.current = true; if (last.current === null) last.current = c; return; }
    if (c === last.current) return;
    last.current = c;
    onDraftChange(asPayload(d));
  }, [args.wizard, args.pkg, onDraftChange]);

  return draft;
}
