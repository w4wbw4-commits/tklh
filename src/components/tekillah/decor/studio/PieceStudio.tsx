import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Box, Check, Image as ImageIcon, Maximize2, MessageCircle, Plus, X } from "lucide-react";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import type { DecorItem } from "@/data/tklhCatalog";
import { catalogImg } from "@/design/images";
import { COLOUR_NAMES, DENSITIES, LIGHTS, PALETTES, PIECE_BASE, PIECE_KINDS, PIECE_NAMES, STUDIO_HEX, type PieceKind } from "@/design/studio";
import { chosenKinds, orderPieceKinds, completeFor, designSummary, findPiece, flowerColours, pieceName, type PieceDesign } from "@/lib/decor/pieces";
import { catOf, idOf, packageIncludes, storeDecor } from "@/lib/order/order";
import { num } from "@/lib/tklhPackages";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { useOrder, type StudioRequest } from "@/components/tekillah/store/OrderContext";
import { Money, useTx } from "@/components/tekillah/store/parts";
import type { PieceLook, PieceView } from "./three/pieceScene";
import "@/styles/packages.css";
import "@/styles/store.css";
import "@/styles/studio-pieces.css";

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** The live 3D view. three.js and the builders load here, on first open, and the view stops when it unmounts. */
function Stage3D({ kind, tags, look, onState }: { kind: PieceKind; tags: string[]; look: PieceLook; onState: (s: "ready" | "none") => void }) {
  const host = useRef<HTMLDivElement>(null); const view = useRef<PieceView | null>(null); const latest = useRef({ kind, tags, look }); latest.current = { kind, tags, look };
  useEffect(() => {
    let dead = false;
    import("./three/pieceScene").then(m => {
      if (dead || !host.current) return; const now = latest.current;
      const v = m.ok() ? m.mount(host.current, now.kind, now.tags, now.look, reducedMotion()) : null;
      if (!v) { onState("none"); return; }
      view.current = v; onState("ready");
    }).catch(() => { if (!dead) onState("none"); });
    return () => { dead = true; view.current?.dispose(); view.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sig = JSON.stringify([kind, tags, look]);
  useEffect(() => { view.current?.update(kind, tags, look); }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="tkz-v" ref={host} />;
}

/** «صمّم تنسيقك»: the kosha, the entrance and the reception table, live in 3D, with four simple decisions. */
export default function PieceStudio() {
  const o = useOrder(); const { dir } = useTx(); const last = useRef<StudioRequest | null>(null);
  if (o.studio) last.current = o.studio;
  const req = o.studio ?? last.current;
  return <Overlay open={!!o.studio} onClose={o.closeStudio} overlayClassName="tks-scrim tkz-scrim" className="tk-store pkg-scope tkz-p" dir={dir} aria-describedby={undefined}>
    {req && <Body key={req.n} req={req} />}
  </Overlay>;
}

function Body({ req }: { req: StudioRequest }) {
  const o = useOrder(); const { ar, tx, p, sar } = useTx(); const pkg = req.src === "pkg";
  const lists = useMemo(() => Object.fromEntries(PIECE_KINDS.map(k => [k, storeDecor(k)])) as Record<PieceKind, DecorItem[]>, []);
  // A package in the order already holds its kosha: from the store, the kosha tab is closed and no second kosha can be added.
  const [locked] = useState(() => !pkg && o.lines.some(l => catOf(l.key) === "pkg" && packageIncludes(idOf(l.key)).includes("decor")));
  const open = (k: PieceKind) => !(locked && k === "kosha");
  const [start] = useState(() => {
    const ids: PieceDesign["ids"] = {}; for (const k of PIECE_KINDS) { const x = findPiece(req.design.ids[k]); if (x?.kind === k && open(k)) ids[k] = x.id; }
    const first = (req.focus && open(req.focus) ? req.focus : undefined) ?? PIECE_KINDS.find(k => ids[k]) ?? (locked ? "entrance" : "kosha");
    if (!ids[first]) ids[first] = locked ? completeFor(first, undefined, lists[first]) : lists[first][0]?.id;
    return { first, design: { ...req.design, ids, base: { ...req.design.base } } as PieceDesign };
  });
  const [d, setD] = useState<PieceDesign>(start.design);
  const [piece, setPiece] = useState<PieceKind>(start.first);
  const [view, setView] = useState<"3d" | "photo">("3d"); const [gl, setGl] = useState<"wait" | "ready" | "none">("wait"); const [zoom, setZoom] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const item = findPiece(d.ids[piece]); const base = PIECE_BASE[piece]; const flowers = flowerColours(d, item);
  const photo = gl === "none" || view === "photo"; const name = item ? p(pieceName(item)) : p(PIECE_NAMES[piece]);
  const price = (x: DecorItem) => x.solo ?? 0;
  const kinds = chosenKinds(d); const total = kinds.reduce((sum, k) => sum + (findPiece(d.ids[k])?.solo ?? 0), 0);
  const items = item && !lists[piece].some(x => x.id === item.id) ? [item, ...lists[piece]] : lists[piece];
  const look: PieceLook = { flowers, sofa: d.base.sofa, back: d.base.back, top: d.base.top, density: d.dens, light: d.light };

  const pick = (k: PieceKind) => {
    if (!open(k)) return;
    if (!d.ids[k]) { const id = completeFor(k, d.ids.kosha, lists[k]); if (id) setD(x => ({ ...x, ids: { ...x.ids, [k]: id } })); }
    setPiece(k); if (gl !== "none") setView("3d");
  };
  const tabs = tabRow<PieceKind>({ ids: PIECE_KINDS, value: piece, onChange: pick, prefix: "tkz-pc", label: tx("قطع التنسيق", "Decor pieces"), panelId: "tkz-body", disabled: k => !open(k) });
  // the chosen design sits in the middle of the strip
  useEffect(() => { const on = strip.current?.querySelector<HTMLElement>('[aria-pressed="true"]'); const ls = strip.current; if (on && ls) ls.scrollLeft = on.offsetLeft - ls.clientWidth / 2 + on.clientWidth / 2; }, [piece, d.ids[piece]]); // eslint-disable-line react-hooks/exhaustive-deps

  const drop = () => {
    if (locked) { const other = kinds.find(k => k !== piece); if (!other) return; setD(x => { const ids = { ...x.ids }; delete ids[piece]; return { ...x, ids }; }); setPiece(other); return; }
    setD(x => { const ids = { ...x.ids }; delete ids[piece]; if (!ids.kosha) ids.kosha = lists.kosha[0]?.id; return { ...x, ids }; }); setPiece("kosha");
  };
  const summary = designSummary(d);
  const call = buildWhatsappLink({ message: ar
    ? `السلام عليكم، أبي أكلم منسق تِكله عن تنسيقي${req.pkName ? ` في ${req.pkName[0]}` : ""}:\n${summary[0]}`
    : `Hello, I would like to talk to a TKLH coordinator about my decor${req.pkName ? ` in ${req.pkName[1]}` : ""}:\n${summary[1]}` });
  const save = () => {
    const design: PieceDesign = { ...d, ids: Object.fromEntries(kinds.map(k => [k, d.ids[k]])) };
    if (pkg) { req.onSave?.(design); o.closeStudio(); return; }
    // pieces the customer swapped leave the order, then every chosen piece goes in with its choices
    Object.values(req.design.ids).forEach(id => { if (id && !Object.values(design.ids).includes(id)) o.remove(`decor:${id}`); });
    const { ids: _ids, look: _look, ...choices } = design;
    const included = o.lines.some(l => catOf(l.key) === "pkg" && packageIncludes(idOf(l.key)).includes("decor"));
    orderPieceKinds(design, included).forEach(k => o.put({ key: `decor:${d.ids[k]}`, qty: 1, studio: { ...choices, ids: {} } }, true));
    o.closeStudio();
  };
  const seg = <T extends string>(rows: readonly (readonly [T, readonly [string, string]])[], value: T, set: (v: T) => void, label: string) =>
    <div className="tkz-seg" role="group" aria-label={label}>{rows.map(([key, n]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => set(key)}>{n[ar ? 0 : 1]}</button>)}</div>;
  const pieces = (n: number) => tx(`تنسيقك · ${n} ${n === 1 ? "قطعة" : "قطع"}`, `Your decor · ${n} ${n === 1 ? "piece" : "pieces"}`);
  const fullLabel = tx("اعرض صورة القطعة بالحجم الكامل", "Show the piece's photo in full size");

  return <>
    <OverlayBar className="tkz-hd"><div><span className="kick">{tx("صمّم تنسيقك", "Design your decor")}</span><Dialog.Title asChild><h3>{name}</h3></Dialog.Title></div>
      <button type="button" className="tk-x" aria-label={tx("إغلاق", "Close")} onClick={o.closeStudio}><X aria-hidden="true" /></button></OverlayBar>
    <div className="tkz-pc" {...tabs.list}>{PIECE_KINDS.map(k => { const x = findPiece(d.ids[k]);
      if (!open(k)) return <button key={k} type="button" {...tabs.tab(k)} tabIndex={-1} aria-disabled="true" className="in"><i><Check aria-hidden="true" /></i><span><b>{p(PIECE_NAMES[k])}</b><small>{tx("داخل باقتك", "In your package")}</small></span></button>;
      return <button key={k} type="button" {...tabs.tab(k)} className={x ? "" : "add"} onClick={() => pick(k)}>
        {x ? <img {...catalogImg(x.img, "thumb")} alt="" /> : <i><Plus aria-hidden="true" /></i>}<span><b>{p(PIECE_NAMES[k])}</b><small>{x ? x.code : tx("أضفها", "Add it")}</small></span></button>; })}</div>
    <div className="tkz-bd" {...tabs.panel}>
      <div className="tkz-lf">
      <div className={`tkz-st${photo ? " photo" : ""}`}>
        {item && <Stage3D kind={piece} tags={item.tags} look={look} onState={setGl} />}
        {photo && item && <img className="tkz-ph" {...catalogImg(item.img, "card", true)} alt={name} />}
        {gl === "wait" && <div className="tkz-wait" role="status">{tx("نجهّز التصوّر 3D…", "Preparing the 3D view…")}</div>}
        {gl === "ready" && <div className="tkz-vt" role="group" aria-label={tx("طريقة العرض", "View")}>
          <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}><Box aria-hidden="true" />3D</button>
          <button type="button" aria-pressed={view === "photo"} onClick={() => setView("photo")}><ImageIcon aria-hidden="true" />{tx("الصورة", "Photo")}</button></div>}
        {gl === "ready" && !photo && <span className="tkz-hint">{tx("اسحب للدوران", "Drag to rotate")}</span>}
        {gl === "none" && <p className="tkz-no3d">{tx("جهازك ما يدعم العرض 3D، فنعرض لك صورة القطعة الحقيقية.", "Your device does not support the 3D view, so the real photo of the piece is shown.")}</p>}
        {!photo && item && <button type="button" className="tkz-pvm" aria-label={fullLabel} onClick={() => setZoom(true)}><img {...catalogImg(item.img, "thumb")} alt="" /><i><Maximize2 aria-hidden="true" /></i></button>}
      </div>
      {item && <button type="button" className="tkz-pv" aria-label={fullLabel} onClick={() => setZoom(true)}><img {...catalogImg(item.img, "thumb")} alt="" />
        <span><b>{tx("صورة القطعة الحقيقية", "The real photo of the piece")}</b><small>{tx("اضغطها وشوفها كاملة", "Press it to see it in full")}</small></span><i><Maximize2 aria-hidden="true" /></i></button>}
      <p className="tkz-note">{tx("التصوّر 3D تقريبي للألوان وكمية الورد. القطعة نفسها مثل الصورة، والمنسق يأكد معك التفاصيل.", "The 3D view is an approximation of the colours and the amount of flowers. The piece itself is as in the photo, and the coordinator confirms the details with you.")}</p>
      </div>
      <div className="tkz-cf">
        <fieldset><legend>{tx("ألوان الورد", "Flower colours")}<small aria-hidden="true">{flowers.map((c, i) => <i key={i} style={{ background: STUDIO_HEX[c] }} />)}</small></legend>
          <div className="tkz-pal">{PALETTES.map(pal => { const cs = pal.colours ?? flowerColours({ ...d, pal: "photo" }, item);
            return <button key={pal.key} type="button" aria-pressed={d.pal === pal.key} onClick={() => setD(x => ({ ...x, pal: pal.key }))}><span aria-hidden="true">{cs.map((c, i) => <i key={i} style={{ background: STUDIO_HEX[c] }} />)}</span>{p(pal.name)}</button>; })}</div></fieldset>
        <fieldset><legend>{tx("كمية الورد", "Amount of flowers")}</legend>{seg(DENSITIES, d.dens, v => setD(x => ({ ...x, dens: v })), tx("كمية الورد", "Amount of flowers"))}</fieldset>
        <fieldset><legend>{p(base.title)}</legend><div className="tkz-sw">{base.options.map(c => { const cn = COLOUR_NAMES[c] ?? ["", ""];
          return <button key={c} type="button" aria-pressed={d.base[base.key] === c} aria-label={p(cn)} onClick={() => setD(x => ({ ...x, base: { ...x.base, [base.key]: c } }))}><i style={{ background: STUDIO_HEX[c] }} /><small aria-hidden="true">{p(cn)}</small></button>; })}</div></fieldset>
        <fieldset><legend>{tx("الإضاءة", "Lighting")}</legend>{seg(LIGHTS, d.light, v => setD(x => ({ ...x, light: v })), tx("الإضاءة", "Lighting"))}</fieldset>
        <fieldset className="tkz-alt"><legend>{tx("غيّر التصميم", "Change the design")}<small>{tx(`${items.length} تصميم`, `${items.length} designs`)}</small></legend>
          <div className="tkz-ls" ref={strip} role="group" tabIndex={0} aria-label={tx("تصاميم القطعة", "Designs of this piece")}>{items.map(x =>
            <button key={x.id} type="button" aria-pressed={x.id === item?.id} aria-label={pkg ? `${p(pieceName(x))} · ${tx("داخل الباقة", "In the package")}` : `${p(pieceName(x))} · ${num(price(x))} ${sar}`} onClick={() => { setD(v => ({ ...v, ids: { ...v.ids, [piece]: x.id } })); if (gl !== "none") setView("3d"); }}>
              <img {...catalogImg(x.img, "thumb")} alt="" /><b>{x.code}</b>{pkg ? <small className="in">{tx("داخل الباقة", "In the package")}</small> : <small>{num(price(x))}</small>}</button>)}</div>
          {piece !== "kosha" && (!locked || kinds.length > 1) && <button type="button" className="tkz-rm" onClick={drop}>{tx(`ما أبي ${PIECE_NAMES[piece][0]}`, `I do not want the ${PIECE_NAMES[piece][1].toLowerCase()}`)}</button>}</fieldset>
      </div>
    </div>
    <OverlayBar className="tkz-ft">
      <div className="sum"><small>{pieces(kinds.length)}</small>{pkg
        ? <><b className="pk">{tx("داخل سعر الباقة", "Inside the package price")}</b><span className="nt">{tx("السعر تقديري، ويأكده المنسق على القطع اللي اخترتها", "The price is an estimate, and the coordinator confirms it for the pieces you chose")}</span></>
        : <><b><Money n={total} /></b><span className="nt">{tx("التنسيق كله يُحسب خدمة وحدة", "All the decor counts as one service")}</span></>}</div>
      <a className="tkb gh" href={call} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />{tx("كلّم منسق", "Talk to a coordinator")}</a>
      <button type="button" className="tkb" onClick={save}>{pkg ? tx("احفظ تنسيقي مع الباقة", "Save my decor with the package") : tx("أضف تنسيقي للطلب", "Add my decor to the order")}</button>
    </OverlayBar>
    <Overlay open={zoom && !!item} onClose={() => setZoom(false)} overlayClassName="tkz-lb-scrim" className="tk-store tkz-lb" dir={ar ? "rtl" : "ltr"} aria-describedby={undefined} onClick={e => { if (e.target === e.currentTarget) setZoom(false); }}>
      {item && <><img {...catalogImg(item.img, "full", true)} alt={name} /><Dialog.Title asChild><b className="tkz-lbc">{name}</b></Dialog.Title>
        <button type="button" className="tk-x" aria-label={tx("إغلاق الصورة", "Close the photo")} onClick={() => setZoom(false)}><X aria-hidden="true" /></button></>}
    </Overlay>
  </>;
}
