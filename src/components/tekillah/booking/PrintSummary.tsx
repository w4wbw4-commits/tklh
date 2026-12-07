import { createPortal } from "react-dom";
import { CITY } from "@/design/booking";
import { guestsText, longDate, type OrderRequest } from "@/lib/order/request";
import { num } from "@/lib/tklhPackages";
import { useTx } from "@/components/tekillah/store/parts";

/** Prints only the summary below: the page and every open window are hidden while printing. */
export function printSummary() {
  const done = () => { document.body.classList.remove("tkk-printing"); window.removeEventListener("afterprint", done); };
  document.body.classList.add("tkk-printing"); window.addEventListener("afterprint", done); window.print();
}

/** The printable request summary (logo, request number, lines, totals). Hidden on screen. `name` is shown only when the caller still holds it in memory. */
export function PrintSummary({ req, name }: { req: OrderRequest; name?: string }) {
  const { ar, tx, p, dir } = useTx();
  return createPortal(<div className="tkk-print" dir={dir} aria-hidden="true"><div className="pp">
    <div className="ph"><i className="lg" /><div><b>{tx("ملخص طلب مبدئي", "Preliminary request summary")}</b><small>{tx("مو فاتورة. السعر يتأكد بعد تأكيد التوفر.", "Not an invoice. The price is confirmed after availability is confirmed.")}</small></div><span className="ltr">{req.ref}</span></div>
    <dl>
      {name && <div><dt>{tx("الاسم", "Name")}</dt><dd>{name}</dd></div>}
      <div><dt>{tx("التاريخ", "Date")}</dt><dd>{longDate(req.date, ar)}</dd></div>
      <div><dt>{tx("الضيوف", "Guests")}</dt><dd>{guestsText(req.men, req.women, ar)}</dd></div>
      <div><dt>{tx("المدينة", "City")}</dt><dd>{p(CITY)}</dd></div>
    </dl>
    <table><thead><tr><th>{tx("البند", "Item")}</th><th>{tx("الكمية", "Qty")}</th><th>{tx("السعر (ريال)", "Price (SAR)")}</th></tr></thead>
      <tbody>{req.items.map((i, n) => <tr key={n}><td>{p(i.name)}{p(i.detail) && <small>{p(i.detail)}</small>}</td><td className="ltr">{i.qty}</td><td className="ltr">{num(i.unit * i.qty)}</td></tr>)}</tbody></table>
    <div className="pt">
      <div><span>{tx("المجموع", "Subtotal")}</span><span className="ltr">{num(req.sub)}</span></div>
      {req.discount > 0 && <div><span>{tx("خصم حنا لك تِكله", "TKLH discount")}</span><span className="ltr">−{num(req.discount)}</span></div>}
      <div className="g"><b>{tx("الإجمالي المبدئي (ريال)", "Preliminary total (SAR)")}</b><b className="ltr">{num(req.total)}</b></div>
      <div><span>{tx("العربون بعد التأكيد", "Deposit after confirmation")}</span><span className="ltr">{num(req.deposit)}</span></div>
    </div>
    <p className="pf">tklh.sa</p>
  </div></div>, document.body);
}
