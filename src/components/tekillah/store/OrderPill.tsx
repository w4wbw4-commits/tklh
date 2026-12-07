import { num } from "@/lib/tklhPackages";
import "@/styles/store.css";
import { useOrder } from "./OrderContext";
import { useTx } from "./parts";

/** Floating «طلبك» pill: line count and the order total; it bumps when something is added and opens the order drawer. */
export function OrderPill() {
  const { lines, totals, bump, openDrawer } = useOrder(); const { tx, sar, dir } = useTx();
  return <button type="button" dir={dir} className="tk-store pkg-scope tkcart-b on" aria-haspopup="dialog" onClick={openDrawer}
    aria-label={tx(`طلبك: ${lines.length} · ${num(totals.total)} ريال`, `Your order: ${lines.length} · SAR ${num(totals.total)}`)}>
    <span key={bump} className={bump ? "bump" : ""}><i>{lines.length}</i>{tx("طلبك", "Your order")} · <b>{num(totals.total)}</b> {sar}</span>
  </button>;
}
