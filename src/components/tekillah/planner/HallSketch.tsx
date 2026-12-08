import { useMemo } from "react";
import { num } from "@/lib/tklhPackages";
import { PT } from "@/design/planner";
import type { Pair } from "@/design/store";

/** R5: the guests drawn as a hall, copied from the owner's planner model. A drawing only: it never sets a capacity. */
type Kind = "sadr" | "kosha" | "stage";
type Mode = "majlis" | "theatre";
interface Cell { u: number; y: number; ring?: number; o?: number }

const PW = (y: number) => 150 + 60 * (y - 62) / 198, PX = (u: number, y: number) => 170 + u * PW(y), PS = (y: number) => PW(y) / 210;

function seating(mode: Mode, n: number) {
  const cells: Cell[] = [];
  if (mode === "majlis") {
    // a men's majlis goes around the hall; more guests add a second ring inside the first
    ([[.95, 82, 254, .3], [.83, 96, 240, .3], [.71, 110, 226, .32]] as const).forEach(([w, top, bot, gap], ring) => {
      for (let y = top; y <= bot; y += 6) for (const sd of [1, -1]) cells.push({ u: w * sd, y, ring, o: 1 });
      for (let u = gap; u <= w - .07; u += .068) for (const sd of [1, -1]) { cells.push({ u: u * sd, y: top - 4, ring, o: 0 }); cells.push({ u: u * sd, y: bot + 4, ring, o: 2 }); }
    });
    cells.sort((a, b) => (a.ring ?? 0) - (b.ring ?? 0) || (a.o ?? 0) - (b.o ?? 0) || (a.o === 1 ? a.y - b.y : Math.abs(a.u) - Math.abs(b.u)));
  } else {
    const us = [.22, .32, .42, .52, .62, .72, .82, .92];
    for (let y = 90; y <= 252; y += 10.5) for (const u of us) for (const sd of [1, -1]) cells.push({ u: u * sd, y });
    cells.sort((a, b) => a.y - b.y || Math.abs(a.u) - Math.abs(b.u));
  }
  const unit = Math.max(1, Math.ceil(n / cells.length));
  return { cells, unit, used: Math.min(cells.length, Math.ceil(n / unit)) };
}

const FLOOR = (() => {
  const out: [number, number, number, number][] = [];
  for (let i = -6; i <= 6; i++) { const k = i / 5; out.push([170 + k * 150, 62, 170 + k * 210, 260]); }
  for (let j = 1; j <= 7; j++) { const y = 62 + 198 * Math.pow(j / 7, 1.7); out.push([0, y, 340, y]); }
  return out;
})();
const KOSHA_FLOWERS = (() => {
  const C = ["#E9B8C1", "#D98C9C", "#F3D7DC", "#8A3A47", "#F6E3D6"]; let r = 7; const out: { x: number; y: number; r: number; c: string }[] = [];
  for (let i = 0; i < 26; i++) { const ang = Math.PI * (1 - i / 25); r = (r * 9301 + 49297) % 233280; out.push({ x: 170 + Math.cos(ang) * 46, y: 58 - Math.sin(ang) * 30, r: 3 + (r % 3), c: C[i % 5] }); }
  return out;
})();
const Arch = ({ x, w }: { x: number; w: number }) => <>
  <path d={`M${x} 60V30a${w / 2} ${w / 2.4} 0 0 1 ${w} 0V60`} className="hw-a" />
  <path d={`M${x + 5} 60V31a${w / 2 - 5} ${w / 2.4 - 4} 0 0 1 ${w - 10} 0V60`} className="hw-b" />
</>;

function Hall({ label, n, kind, tx }: { label: string; n: number; kind: Kind; tx: (p: Pair, v?: Record<string, string | number>) => string }) {
  const mode: Mode = kind === "sadr" ? "majlis" : "theatre";
  const S = useMemo(() => seating(mode, n), [mode, n]);
  const seats = n ? tx(PT.seats, { n: num(n) }) : "—";
  const kindText = tx(mode === "majlis" ? PT.majlis : kind === "kosha" ? PT.rowsKosha : PT.rowsStage);
  const unitText = S.unit > 1 ? tx(PT.seatMany, { n: num(S.unit) }) : tx(PT.seatOne);
  return <div className="hall">
    <header><span>{label}</span><b className="ltr">{n ? num(n) : "—"}</b></header>
    <div className="stage" role="img" aria-label={`${label}: ${seats}, ${kindText}`}>
      <svg className="hall-bg" viewBox="0 0 340 260" preserveAspectRatio="none" aria-hidden="true">
        <rect width="340" height="62" className="hw-w" /><Arch x={18} w={58} /><Arch x={96} w={40} /><Arch x={204} w={40} /><Arch x={264} w={58} />
        <polygon points="0,62 340,62 340,260 0,260" className="hw-f" />
        <g className="hw-g">{FLOOR.map((l, i) => <line key={i} x1={l[0].toFixed(1)} y1={l[1].toFixed(1)} x2={l[2].toFixed(1)} y2={l[3].toFixed(1)} />)}</g>
        <polygon points="149,62 191,62 199.4,260 140.6,260" className="hw-c" />
        {/* flowers belong to the kosha only: never in the men's hall */}
        {kind === "kosha" && KOSHA_FLOWERS.map((f, i) => <circle key={i} cx={f.x.toFixed(1)} cy={f.y.toFixed(1)} r={f.r} fill={f.c} />)}
        {kind === "kosha"
          ? <><rect x="146" y="44" width="48" height="12" rx="5" className="hw-s" /><rect x="142" y="50" width="56" height="9" rx="3" className="hw-s" /></>
          : <><rect x="112" y="46" width="116" height="10" rx="4" className="hw-s" /><rect x="108" y="52" width="124" height="8" rx="3" className="hw-s" /></>}
        <g className="hw-ch"><line x1="170" y1="0" x2="170" y2="10" /><path d="M150 14q20 12 40 0M156 18q14 8 28 0" /><circle cx="150" cy="14" r="1.6" /><circle cx="190" cy="14" r="1.6" /><circle cx="170" cy="22" r="2" /><circle cx="160" cy="20" r="1.3" /><circle cx="180" cy="20" r="1.3" /></g>
        <g className="hw-sc"><circle cx="8" cy="40" r="2.4" /><circle cx="332" cy="40" r="2.4" /></g>
        <g className="seats">{S.cells.map((c, i) => { const s = PS(c.y), w = (mode === "majlis" ? 7.6 : 6.4) * s, h = (mode === "majlis" ? 4.2 : 3.6) * s;
          return <rect key={i} className={i < S.used ? "hs" : "hs e"} x={(PX(c.u, c.y) - w / 2).toFixed(1)} y={(c.y - h).toFixed(1)} width={w.toFixed(2)} height={h.toFixed(2)} rx={(h * .35).toFixed(2)} />; })}</g>
      </svg>
      <span className="hall-tag">{tx(kind === "kosha" ? PT.tagKosha : kind === "sadr" ? PT.tagSadr : PT.tagStage)}</span>
    </div>
    <p className="hall-cap"><b>{seats}</b> · {kindText} · {unitText}</p>
  </div>;
}

/** Men's and women's halls for split occasions, one hall otherwise. `side` = inside the summary card. */
export function HallSketch({ split, men, women, guests, kosha, side, tx }: { split: boolean; men: number; women: number; guests: number; kosha?: boolean; side?: boolean; tx: (p: Pair, v?: Record<string, string | number>) => string }) {
  return <>
    <div className={`maj ${side ? "side" : "m-only"}`}>
      {split ? <><Hall label={tx(PT.menHall)} n={men} kind="sadr" tx={tx} /><Hall label={tx(PT.womenHall)} n={women} kind="kosha" tx={tx} /></>
        : <Hall label={tx(PT.all)} n={guests} kind={kosha ? "kosha" : "stage"} tx={tx} />}
    </div>
    <p className={`maj-note ${side ? "" : "m-only"}`}>{tx(PT.hallNote)}</p>
  </>;
}
