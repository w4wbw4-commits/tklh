import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { loadPendingPlan } from "@/lib/pendingPlan";
import { createPackage, DEFAULT_EVENT, type PackageState, type Tier, type EventDetails, tierPick } from "@/lib/tklhPackages";

const KEY = "tklh_catalog_package_v1";
interface SharedState { tier: Tier; state: PackageState }
function initialState(): SharedState {
  try { const raw = localStorage.getItem(KEY); if (raw) { const parsed = JSON.parse(raw); if (["basic", "tklh", "premium"].includes(parsed.tier) && parsed.state?.event && parsed.state?.selections && Array.isArray(parsed.state.services)) return parsed; } } catch { /* safe default */ }
  const draft = loadPendingPlan();
  const event = draft?.date ? { date: draft.date, men: draft.men, women: draft.women, type: draft.eventType } : DEFAULT_EVENT;
  return { tier: "tklh", state: createPackage("tklh", event) };
}
interface ContextValue extends SharedState { setState: (updater: (previous: PackageState) => PackageState) => void; selectTier: (tier: Tier) => void; changeEvent: (patch: Partial<EventDetails>) => void }
const Context = createContext<ContextValue | null>(null);
export function PackageProvider({ children }: { children: ReactNode }) {
  const [shared, setShared] = useState(initialState);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(shared)); } catch { /* private browsing */ } }, [shared]);
  const setState = (updater: (previous: PackageState) => PackageState) => setShared(prev => ({ ...prev, state: updater(prev.state) }));
  const keepDecor = (next: PackageState, previous: PackageState): PackageState => ({ ...next, modified: !!previous.selections.studio, selections: { ...next.selections, ...(previous.selections.studio ? { studio: previous.selections.studio, kosha: previous.selections.studio.base } : {}), decorCall: previous.selections.decorCall, decorMode: previous.selections.decorMode } });
  const selectTier = (tier: Tier) => setShared(prev => prev.tier === tier ? prev : ({ tier, state: keepDecor(createPackage(tier, prev.state.event), prev.state) }));
  const changeEvent = (patch: Partial<EventDetails>) => setShared(prev => { const event = { ...prev.state.event, ...patch }; return { ...prev, state: keepDecor({ ...prev.state, event, selections: tierPick(prev.tier, event), quantities: {}, modified: false }, prev.state) }; });
  return <Context.Provider value={{ ...shared, setState, selectTier, changeEvent }}>{children}</Context.Provider>;
}
export function usePackage() { const context = useContext(Context); if (!context) throw new Error("PackageProvider is required"); return context; }