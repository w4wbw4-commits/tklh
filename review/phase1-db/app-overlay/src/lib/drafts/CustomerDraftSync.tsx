// Phase 1 isolated integration: reconciles the browser plan draft with the signed-in customer's
// server draft (customer_drafts, migrations 008 + 011) and asks the customer when the two differ.
import { loadPendingPlan, savePendingPlan, type PendingPlanInput } from "@/lib/pendingPlan";
import { useCustomerDraft } from "./useCustomerDraft";
import { DraftConflictDialog } from "./DraftConflictDialog";
import type { DraftPayload } from "./draftSync";

const readLocal = (): DraftPayload | null => {
  const p = loadPendingPlan();
  if (!p) return null;
  const { savedAt: _s, ...rest } = p as unknown as Record<string, unknown>;
  return rest as DraftPayload;
};
const writeLocal = (p: DraftPayload) => savePendingPlan(p as unknown as PendingPlanInput);

export function CustomerDraftSync() {
  const { conflict, resolveConflict } = useCustomerDraft({ readLocal, writeLocal });
  return <DraftConflictDialog conflict={conflict} onChoose={(k) => { void resolveConflict(k); }} />;
}
