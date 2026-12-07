import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import type { Deal } from "@/data/tklhCatalog.v2";
import { DEFAULT_EVENT } from "@/lib/tklhPackages";
import { dayOf, orderTotals, packageGuests, putLine, removeLine, sanitize, type CartLine, type OrderForm } from "@/lib/order/order";
import type { Cat, DecorSub } from "@/design/store";
import { OrderPill } from "./OrderPill";

/** Order lines only: no name, phone or any other personal data is ever stored. */
const KEY = "tklh_cart_v1";
const load = (): CartLine[] => { try { const raw = localStorage.getItem(KEY); const p = raw ? JSON.parse(raw) : null; return sanitize(Array.isArray(p) ? p : p?.lines); } catch { return []; } };

interface StoreState { open: boolean; cat: Cat; sub: DecorSub }
interface Ctx {
  lines: CartLine[]; totals: ReturnType<typeof orderTotals>; form: OrderForm; setForm: (patch: Partial<OrderForm>) => void;
  guests: { men: number; women: number }; setGuests: (patch: Partial<{ men: number; women: number }>) => void;
  has: (key: string) => boolean; lineOf: (key: string) => CartLine | undefined; put: (line: CartLine, quiet?: boolean) => void; remove: (key: string) => void;
  addPackage: (deal: Deal, look?: string | null) => void;
  store: StoreState; openStore: (cat?: Cat, sub?: DecorSub) => void; closeStore: () => void;
  drawer: boolean; openDrawer: () => void; closeDrawer: () => void; bump: number;
}
const Context = createContext<Ctx | null>(null);
export const useOrder = () => { const value = useContext(Context); if (!value) throw new Error("useOrder must be used within OrderProvider"); return value; };

const StoreSheet = lazy(() => import("./StoreSheet"));
const OrderDrawer = lazy(() => import("./OrderDrawer"));

export function OrderProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(load);
  const [form, setFormState] = useState<OrderForm>({ date: "", men: "", women: "" });
  const [guests, setGuestsState] = useState({ men: DEFAULT_EVENT.men, women: DEFAULT_EVENT.women });
  const [store, setStore] = useState<StoreState>({ open: false, cat: "venue", sub: "kosha" });
  const [drawer, setDrawer] = useState(false); const [bump, setBump] = useState(0);
  const [seen, setSeen] = useState({ store: false, drawer: false });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, lines })); } catch { /* private browsing */ } }, [lines]);
  const totals = useMemo(() => orderTotals(lines, dayOf(form.date)), [lines, form.date]);
  const put = useCallback((line: CartLine, quiet = false) => { setLines(ls => putLine(ls, line)); if (!quiet) setBump(n => n + 1); }, []);
  const remove = useCallback((key: string) => setLines(ls => removeLine(ls, key)), []);
  const openStore = useCallback((cat?: Cat, sub?: DecorSub) => { setSeen(s => ({ ...s, store: true })); setStore(s => ({ open: true, cat: cat ?? s.cat, sub: sub ?? s.sub })); }, []);
  const openDrawer = useCallback(() => { setSeen(s => ({ ...s, drawer: true })); setDrawer(true); }, []);
  const value: Ctx = {
    lines, totals, form, setForm: patch => setFormState(f => ({ ...f, ...patch })), guests, setGuests: patch => setGuestsState(g => ({ ...g, ...patch })),
    has: key => lines.some(l => l.key === key), lineOf: key => lines.find(l => l.key === key), put, remove,
    addPackage: (deal, look) => {
      put({ key: `pkg:${deal.key}`, qty: 1, ...(look ? { look } : {}) });
      const g = packageGuests(deal.section); setFormState(f => ({ ...f, men: g.men ? String(g.men) : "", women: g.women ? String(g.women) : "" }));
      openDrawer();
    },
    store, openStore, closeStore: () => setStore(s => ({ ...s, open: false })), drawer, openDrawer, closeDrawer: () => setDrawer(false), bump,
  };
  return <Context.Provider value={value}>{children}<OrderLayer seen={seen} /></Context.Provider>;
}

/** The floating order pill (customer homepage only) and the lazily loaded store sheet and order drawer. */
function OrderLayer({ seen }: { seen: { store: boolean; drawer: boolean } }) {
  const { pathname } = useLocation(); const { lines } = useOrder();
  const host = typeof window === "undefined" ? "" : window.location.hostname;
  const home = pathname === "/" && !host.startsWith("partner.") && !host.startsWith("admin.");
  return <>
    {home && lines.length > 0 && <OrderPill />}
    <Suspense fallback={null}>{seen.store && <StoreSheet />}{seen.drawer && <OrderDrawer />}</Suspense>
  </>;
}
