import { tr } from "@/design/studioEn";
import { useId, useMemo, useRef, useState, forwardRef, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent } from "react";
import {
  layoutScene, sceneObjects, anchorsFor, currentAnchor, moveObject, resizeObject, stepAnchor, archPoint, colorVar,
  type DesignV2, type SceneLayout, type SceneObject, type FlowerLayout, type ArchLayout, type AnyAnchor,
} from "@/lib/decor";

const VB_W = 600, VB_H = 380;
const LIGHT_COLOR = { warm: "var(--decor-scene-11)", neutral: "var(--decor-scene-12)", ambient: "var(--decor-scene-5)", accent: "var(--decor-scene-11)" } as const;
const LIGHT_OPACITY = { warm: 0.18, neutral: 0.14, ambient: 0.1, accent: 0.08 } as const;

export function projection(d: DesignV2) {
  const W = d.stage.width, D = d.stage.depth, H = d.stage.height;
  const top = Math.max(d.backdrop.height, ...d.arches.map(a => a.height + 20));
  const s = Math.min(0.575, 560 / W, 300 / (top + 0.22 * D + H + 20));
  const y0 = VB_H - 34 - H * s;
  const P = (x: number, y: number, z: number): [number, number] => [VB_W / 2 + x * s, y0 - (y + z * 0.22) * s];
  return { s, y0, P };
}
type Proj = ReturnType<typeof projection>;

function FlowerDefs({ p }: { p: string }) {
  const petals = (n: number, r: number, rx: number, ry: number, rot = 0) =>
    Array.from({ length: n }, (_, i) => { const a = (i / n) * 360 + rot; const rad = (a * Math.PI) / 180; return <ellipse key={i} cx={Math.cos(rad) * r} cy={Math.sin(rad) * r} rx={rx} ry={ry} transform={`rotate(${a} ${Math.cos(rad) * r} ${Math.sin(rad) * r})`} />; });
  return (
    <defs>
      {/* Rose: cupped bloom with a visible spiral */}
      <symbol id={`${p}-rose`} viewBox="-11 -11 22 22" overflow="visible">
        <g fill="currentColor" stroke="var(--decor-stroke-6)" strokeWidth=".6">{petals(5, 5.2, 5.6, 4.4)}<circle r="6.2" /></g>
        <path d="M0,0 m-1,0 a1,1 0 1,1 2,0 a2.6,2.6 0 1,1 -5.2,0 a4.2,4.2 0 1,1 8.4,0" fill="none" stroke="var(--decor-stroke-7)" strokeWidth=".9" strokeLinecap="round" />
      </symbol>
      {/* Peony: big layered ruffles */}
      <symbol id={`${p}-peony`} viewBox="-11 -11 22 22" overflow="visible">
        <g fill="currentColor" stroke="var(--decor-stroke-3)" strokeWidth=".5">{petals(9, 6.8, 4.6, 3.4)}{petals(7, 4, 3.6, 2.8, 20)}{petals(5, 1.8, 2.6, 2, 40)}</g>
        <circle r="1.6" fill="var(--decor-scene-10)" opacity=".9" />
      </symbol>
      {/* Hydrangea: dome of many small four-petal florets */}
      <symbol id={`${p}-hydrangea`} viewBox="-11 -11 22 22" overflow="visible">
        <circle r="9.6" fill="currentColor" opacity=".55" />
        {[[0, 0], [-4.6, -2.6], [4.6, -2.6], [-4.6, 2.6], [4.6, 2.6], [0, -5.4], [0, 5.4], [-7.6, 0], [7.6, 0], [-2.4, -7.6], [2.4, -7.6], [-2.4, 7.4], [2.4, 7.4]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${i * 23})`} fill="currentColor" stroke="var(--decor-stroke-6)" strokeWidth=".35"><circle cx="0" cy="-1.3" r="1.25" /><circle cx="1.3" cy="0" r="1.25" /><circle cx="0" cy="1.3" r="1.25" /><circle cx="-1.3" cy="0" r="1.25" /></g>
        ))}
      </symbol>
      {/* Baby's breath: airy sprays of tiny dots on thin stems */}
      <symbol id={`${p}-babyBreath`} viewBox="-11 -11 22 22" overflow="visible">
        <g stroke="var(--decor-scene-1)" strokeWidth=".45" fill="none">{[[-8, -6], [-4, -9], [1, -10], [6, -8], [9, -3], [-9, 0], [4, -4], [-3, -4]].map(([x, y], i) => <path key={i} d={`M0,9 Q${x * 0.3},${y * 0.2} ${x},${y}`} />)}</g>
        <g fill="currentColor" stroke="var(--decor-stroke-3)" strokeWidth=".25">{[[-8, -6], [-4, -9], [1, -10], [6, -8], [9, -3], [-9, 0], [4, -4], [-3, -4], [-6, -3], [7, -6], [-1, -7], [2, -6], [-7, -8], [5, -10], [8, 0]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.1 : 1.5} />)}</g>
      </symbol>
      <pattern id={`${p}-linen`} width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".45" fill="var(--decor-stroke-3)" /></pattern>
      <linearGradient id={`${p}-sheen`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--decor-scene-12)" stopOpacity=".0" /><stop offset=".45" stopColor="var(--decor-scene-12)" stopOpacity=".35" /><stop offset=".6" stopColor="var(--decor-scene-12)" stopOpacity="0" /></linearGradient>
      <linearGradient id={`${p}-spot`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--decor-scene-11)" stopOpacity=".55" /><stop offset="1" stopColor="var(--decor-scene-11)" stopOpacity="0" /></linearGradient>
    </defs>
  );
}

function StageShape({ L, pr }: { L: SceneLayout; pr: Proj }) {
  const { P, s } = pr; const W = L.stage.w, D = L.stage.d, H = L.stage.h;
  const [xl, yf] = P(-W / 2, 0, 0), [xr] = P(W / 2, 0, 0), [, yb] = P(0, 0, D);
  const face = H * s;
  const top = { wood: "var(--decor-scene-6)", marble: "var(--decor-white)", carpet: "var(--decor-nude)", mirror: "var(--decor-gray)" }[L.stage.floor];
  const lines: JSX.Element[] = [];
  if (L.stage.floor === "wood") for (let y = yb + 6; y < yf; y += 7) lines.push(<line key={y} x1={xl} x2={xr} y1={y} y2={y} stroke="var(--decor-wood)" strokeOpacity=".22" strokeWidth=".8" />);
  if (L.stage.floor === "marble") for (let i = 0; i < 9; i++) { const x = xl + (i + 0.4) * (xr - xl) / 9, y = yb + ((i * 37) % 10) / 10 * (yf - yb) * 0.6; lines.push(<path key={i} d={`M${x} ${y} q8 ${(yf - yb) * 0.2} 22 ${(yf - yb) * 0.25}`} stroke="var(--decor-gray)" strokeWidth=".6" fill="none" opacity=".45" />); }
  if (L.stage.floor === "mirror") for (let i = 0; i < 8; i++) lines.push(<line key={i} x1={xl + i * (xr - xl) / 8} y1={yf} x2={xl + i * (xr - xl) / 8 + 18} y2={yb} stroke="var(--decor-scene-12)" strokeOpacity=".6" strokeWidth="2" />);
  const faceFill = "var(--decor-scene-8)", edge = "var(--decor-stroke-0)";
  const type = L.stage.type;
  let front: JSX.Element;
  if (type === "circular") {
    const bulge = Math.min(40, (yf - yb) * 0.9);
    front = <><path d={`M${xl} ${yb} H${xr} V${yf - bulge * 0.2} Q${(xl + xr) / 2} ${yf + bulge} ${xl} ${yf - bulge * 0.2} Z`} fill={top} stroke={edge} /><path d={`M${xl} ${yf - bulge * 0.2} Q${(xl + xr) / 2} ${yf + bulge} ${xr} ${yf - bulge * 0.2} v${face} Q${(xl + xr) / 2} ${yf + bulge + face} ${xl} ${yf - bulge * 0.2 + face} Z`} fill={faceFill} stroke={edge} /></>;
  } else if (type === "doubleArch") {
    const m = (xl + xr) / 2, b = 16;
    front = <><path d={`M${xl} ${yb} H${xr} V${yf} Q${(m + xr) / 2} ${yf + b} ${m} ${yf} Q${(xl + m) / 2} ${yf + b} ${xl} ${yf} Z`} fill={top} stroke={edge} /><path d={`M${xl} ${yf} Q${(xl + m) / 2} ${yf + b} ${m} ${yf} Q${(m + xr) / 2} ${yf + b} ${xr} ${yf} v${face} Q${(m + xr) / 2} ${yf + b + face} ${m} ${yf + face} Q${(xl + m) / 2} ${yf + b + face} ${xl} ${yf + face} Z`} fill={faceFill} stroke={edge} /></>;
  } else if (type === "royal") {
    const t = face / 3;
    front = <><rect x={xl} y={yb} width={xr - xl} height={yf - yb} fill={top} stroke={edge} />{[0, 1, 2].map(i => <rect key={i} x={xl - i * 10} y={yf + i * t} width={xr - xl + i * 20} height={t} fill={faceFill} stroke={edge} />)}{[0, 1, 2].map(i => <line key={`g${i}`} x1={xl - i * 10} x2={xr + i * 10} y1={yf + i * t + 1} y2={yf + i * t + 1} stroke="var(--decor-gold)" strokeWidth="1.6" />)}</>;
  } else if (type === "classic") {
    const sw = (xr - xl) * 0.7, sx = (xl + xr) / 2 - sw / 2;
    front = <><rect x={xl} y={yb} width={xr - xl} height={yf - yb} fill={top} stroke={edge} /><rect x={xl} y={yf} width={xr - xl} height={face * 0.6} fill={faceFill} stroke={edge} /><rect x={sx} y={yf + face * 0.6} width={sw} height={face * 0.5} fill={faceFill} stroke={edge} /><line x1={xl} x2={xr} y1={yf + 3} y2={yf + 3} stroke="var(--decor-stroke-6)" strokeWidth="1" /></>;
  } else if (type === "modern") {
    front = <><rect x={xl} y={yb} width={xr - xl} height={yf - yb} fill={top} stroke={edge} /><rect x={xl} y={yf} width={xr - xl} height={face * 0.55} fill={faceFill} stroke={edge} /><rect x={xl + 14} y={yf + face * 0.55} width={xr - xl - 28} height={face * 0.45} fill="var(--decor-scene-2)" opacity=".55" /><line x1={xl} x2={xr} y1={yf + face * 0.55} y2={yf + face * 0.55} stroke="var(--decor-scene-11)" strokeWidth="2.4" /></>;
  } else {
    front = <><rect x={xl} y={yb} width={xr - xl} height={yf - yb} fill={top} stroke={edge} /><rect x={xl} y={yf} width={xr - xl} height={face} rx="3" fill={faceFill} stroke={edge} /></>;
  }
  return <g>{front}<g pointerEvents="none">{lines}</g></g>;
}

function Backdrop({ L, pr, p }: { L: SceneLayout; pr: Proj; p: string }) {
  const { P, s } = pr; const b = L.backdrop;
  const [xl, yb] = P(-b.w / 2, 0, b.z), [xr] = P(b.w / 2, 0, b.z), h = b.h * s, yt = yb - h, w = xr - xl;
  const fill = colorVar(b.color), dark = b.color === "black";
  const els: JSX.Element[] = [];
  if (b.backdropKind === "arches") {
    els.push(<path key="w" d={`M${xl} ${yb} V${yt + h * 0.35} A${w / 2} ${h * 0.35} 0 0 1 ${xr} ${yt + h * 0.35} V${yb} Z`} fill={fill} stroke="var(--decor-stroke-0)" />);
    els.push(<path key="i" d={`M${xl + w * 0.12} ${yb} V${yt + h * 0.42} A${w * 0.38} ${h * 0.3} 0 0 1 ${xr - w * 0.12} ${yt + h * 0.42} V${yb}`} fill="none" stroke="var(--decor-stroke-1)" strokeWidth="10" />);
  } else if (b.backdropKind === "panels") {
    els.push(<path key="w" d={`M${xl} ${yb} V${yt + h * 0.2} C${xl + w * 0.17} ${yt - h * 0.1} ${xl + w * 0.33} ${yt + h * 0.35} ${xl + w * 0.5} ${yt + h * 0.05} C${xl + w * 0.67} ${yt - h * 0.25} ${xl + w * 0.83} ${yt + h * 0.3} ${xr} ${yt + h * 0.1} V${yb} Z`} fill={fill} stroke="var(--decor-stroke-0)" />);
    els.push(<path key="i" d={`M${xl + w * 0.07} ${yb} V${yt + h * 0.35} C${xl + w * 0.22} ${yt + h * 0.12} ${xl + w * 0.37} ${yt + h * 0.45} ${xl + w * 0.5} ${yt + h * 0.25} C${xl + w * 0.63} ${yt + h * 0.02} ${xl + w * 0.78} ${yt + h * 0.42} ${xr - w * 0.07} ${yt + h * 0.28} V${yb}`} fill="none" stroke="var(--decor-stroke-2)" strokeWidth="8" />);
  } else if (b.backdropKind === "geometric") {
    els.push(<rect key="w" x={xl} y={yt} width={w} height={h} fill={fill} stroke="var(--decor-stroke-3)" />);
    [[0.15, 0.14, 0.26, 0.72], [0.37, 0.06, 0.26, 0.86], [0.6, 0.18, 0.24, 0.68]].forEach(([fx, fy, fw, fh], i) => els.push(<rect key={`f${i}`} x={xl + fx * w} y={yt + fy * h} width={fw * w} height={fh * h} fill="none" stroke={b.material === "metal" ? "var(--decor-gold)" : "var(--decor-scene-0)"} strokeWidth="5" />));
    els.push(<path key="d" d={`M${xl + w * 0.5} ${yt + h * 0.1} l${w * 0.08} ${h * 0.12} l${-w * 0.08} ${h * 0.12} l${-w * 0.08} ${-h * 0.12} Z`} fill="none" stroke="var(--decor-gold)" strokeWidth="2" />);
  } else {
    els.push(<rect key="w" x={xl} y={yt} width={w} height={h} fill={fill} stroke="var(--decor-stroke-3)" />);
    for (let x = xl + 14; x < xr; x += 16) els.push(<line key={x} x1={x} y1={yt} x2={x} y2={yb} stroke={dark ? "var(--decor-stroke-4)" : "var(--decor-stroke-5)"} strokeWidth="2" />);
    els.push(<path key="sw" d={`M${xl} ${yt} Q${xl + w * 0.25} ${yt + h * 0.22} ${xl + w * 0.5} ${yt} Q${xl + w * 0.75} ${yt + h * 0.22} ${xr} ${yt}`} fill="none" stroke="var(--decor-stroke-6)" strokeWidth="3" />);
  }
  if (b.material === "satin") els.push(<rect key="sh" x={xl} y={yt} width={w} height={h} fill={`url(#${p}-sheen)`} pointerEvents="none" />);
  if (b.material === "wood") for (let y = yt + 10; y < yb; y += 12) els.push(<line key={`wd${y}`} x1={xl} x2={xr} y1={y} y2={y} stroke="var(--decor-wood)" strokeOpacity=".3" />);
  if (b.material === "metal") els.push(<rect key="mt" x={xl + 3} y={yt + 3} width={w - 6} height={h - 6} fill="none" stroke="var(--decor-gold)" strokeWidth="3" />);
  return <g>{els}</g>;
}

function archPath(a: ArchLayout, pr: Proj) {
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) { const q = archPoint(a.arch, i / 40); const [x, y] = pr.P(a.x + q.x, q.y, a.z); pts.push(`${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`); }
  return pts.join(" ");
}

function Sofa({ L, pr, p }: { L: SceneLayout; pr: Proj; p: string }) {
  const { P, s } = pr; const so = L.sofa;
  const [cx, yb] = P(so.x, 0, so.z), sw = so.w * s, sh = so.h * s, x0 = cx - sw / 2;
  const fill = colorVar(so.color), st = "var(--decor-stroke-7)";
  const legs = so.shape === "royal" || so.shape === "classic" ? "var(--decor-gold)" : so.shape === "modern" ? "var(--decor-black)" : "var(--decor-scene-2)";
  const els: JSX.Element[] = [];
  if (so.shape === "royal") {
    els.push(<path key="b" d={`M${x0 + 10} ${yb - sh * 0.35} V${yb - sh * 0.75} Q${cx - sw * 0.25} ${yb - sh * 0.9} ${cx} ${yb - sh} Q${cx + sw * 0.25} ${yb - sh * 0.9} ${x0 + sw - 10} ${yb - sh * 0.75} V${yb - sh * 0.35} Z`} fill={fill} stroke="var(--decor-gold)" strokeWidth="2.4" />);
    els.push(<circle key="c" cx={cx} cy={yb - sh - 4} r="4" fill="var(--decor-gold)" />);
  } else if (so.shape === "curved") {
    els.push(<path key="b" d={`M${x0 + 6} ${yb - sh * 0.3} Q${x0 + 4} ${yb - sh} ${cx} ${yb - sh} Q${x0 + sw - 4} ${yb - sh} ${x0 + sw - 6} ${yb - sh * 0.3} Z`} fill={fill} stroke={st} />);
  } else if (so.shape === "modern") {
    els.push(<rect key="b" x={x0 + 6} y={yb - sh} width={sw - 12} height={sh * 0.55} rx="4" fill={fill} stroke={st} />);
    els.push(<line key="seam" x1={cx} x2={cx} y1={yb - sh + 4} y2={yb - sh * 0.48} stroke={st} />);
  } else {
    els.push(<rect key="b" x={x0 + 8} y={yb - sh} width={sw - 16} height={sh * 0.62} rx={Math.min(20, sh * 0.3)} fill={fill} stroke="var(--decor-stroke-6)" />);
  }
  const seatY = yb - sh * (so.shape === "modern" ? 0.5 : 0.44), seatH = sh * (so.shape === "modern" ? 0.3 : 0.32);
  els.push(<rect key="s" x={x0 + 4} y={seatY} width={sw - 8} height={seatH} rx={so.shape === "modern" ? 3 : 10} fill={fill} stroke={st} />);
  const armW = so.shape === "modern" ? 12 : 22 * Math.max(0.7, s / 0.575), armR = so.shape === "classic" || so.shape === "royal" ? 10 : so.shape === "curved" ? 14 : 2;
  els.push(<rect key="al" x={x0} y={seatY - sh * 0.14} width={armW} height={seatH + sh * 0.14} rx={armR} fill={fill} stroke={st} />);
  els.push(<rect key="ar" x={x0 + sw - armW} y={seatY - sh * 0.14} width={armW} height={seatH + sh * 0.14} rx={armR} fill={fill} stroke={st} />);
  const legTop = seatY + seatH;
  for (const lx of [x0 + 10, x0 + sw - 10]) els.push(<line key={`l${lx}`} x1={lx} x2={lx} y1={legTop} y2={yb} stroke={legs} strokeWidth={so.shape === "modern" ? 2 : 3} />);
  if (so.material === "velvet") els.push(<rect key="v" x={x0 + 8} y={yb - sh} width={sw - 16} height={sh * 0.3} rx="10" fill="var(--decor-scene-12)" opacity=".1" pointerEvents="none" />);
  if (so.material === "leather") els.push(<path key="lh" d={`M${x0 + 18} ${yb - sh + 6} H${x0 + sw - 18}`} stroke="var(--decor-scene-12)" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" pointerEvents="none" />);
  if (so.material === "linen") els.push(<rect key="ln" x={x0 + 4} y={yb - sh} width={sw - 8} height={sh * 0.8} fill={`url(#${p}-linen)`} pointerEvents="none" />);
  if (so.material === "satin") els.push(<rect key="st" x={x0 + 4} y={yb - sh} width={sw - 8} height={sh * 0.8} fill={`url(#${p}-sheen)`} pointerEvents="none" />);
  return <g>{els}</g>;
}

function PropShape({ o, pr }: { o: SceneLayout["props"][number]; pr: Proj }) {
  const { P, s } = pr; const [cx, yb] = P(o.x, 0, o.z), w = o.w * s, h = o.h * s;
  switch (o.propKind) {
    case "candles": return <g>{[-0.3, 0, 0.3].map((f, i) => { const ch = h * (0.55 + i * 0.2 - (i === 2 ? 0.3 : 0)); return <g key={i}><rect x={cx + f * w - 4} y={yb - ch} width="8" height={ch} fill="var(--decor-scene-10)" stroke="var(--decor-stroke-8)" /><ellipse cx={cx + f * w} cy={yb - ch - 4} rx="2.6" ry="4" fill="var(--decor-scene-9)" /></g>; })}</g>;
    case "lanterns": return <g><rect x={cx - w / 2} y={yb - h} width={w} height={h} rx="3" fill="var(--decor-scene-9)" fillOpacity=".25" stroke="var(--decor-gold)" strokeWidth="2" /><path d={`M${cx - w / 2} ${yb - h} L${cx} ${yb - h - 10} L${cx + w / 2} ${yb - h}`} fill="none" stroke="var(--decor-gold)" strokeWidth="2" /><ellipse cx={cx} cy={yb - h * 0.45} rx="3" ry="5" fill="var(--decor-scene-9)" /></g>;
    case "planters": return <g><path d={`M${cx - w * 0.35} ${yb - h * 0.35} H${cx + w * 0.35} L${cx + w * 0.26} ${yb} H${cx - w * 0.26} Z`} fill="var(--decor-wood)" stroke="var(--decor-stroke-6)" />{[[-0.2, 0.55], [0.15, 0.62], [0, 0.8], [-0.3, 0.75], [0.3, 0.72]].map(([fx, fy], i) => <circle key={i} cx={cx + fx * w} cy={yb - fy * h} r={w * 0.26} fill="var(--decor-green)" stroke="var(--decor-stroke-6)" />)}</g>;
    case "pedestals": return <g><rect x={cx - w * 0.18} y={yb - h} width={w * 0.36} height={h} fill="var(--decor-white)" stroke="var(--decor-stroke-6)" /><rect x={cx - w * 0.32} y={yb - h - 6} width={w * 0.64} height="6" fill="var(--decor-white)" stroke="var(--decor-stroke-6)" /><rect x={cx - w * 0.3} y={yb - 6} width={w * 0.6} height="6" fill="var(--decor-white)" stroke="var(--decor-stroke-6)" /></g>;
  }
}

function Flowers({ f, pr, p }: { f: FlowerLayout; pr: Proj; p: string }) {
  const { P, s } = pr;
  const items = useMemo(() => f.blooms.map(b => { const [x, y] = P(b.x, b.y, b.z); return { b, x, y }; }).sort((a, c) => a.y - c.y), [f, P]);
  const leaves = useMemo(() => f.leaves.map(l => { const [x, y] = P(l.x, l.y, l.z); return { l, x, y }; }), [f, P]);
  return (
    <g>
      {leaves.map(({ l, x, y }, i) => <ellipse key={`l${i}`} cx={x} cy={y} rx={l.s * s * 0.9} ry={l.s * s * 0.42} fill="var(--decor-scene-1)" opacity=".85" transform={`rotate(${(l.rot * 57).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})`} />)}
      {items.map(({ b, x, y }, i) => { const r = b.r * s; return <use key={i} href={`#${p}-${b.type}`} x={x - r} y={y - r} width={r * 2} height={r * 2} style={{ color: colorVar(b.color) }} />; })}
    </g>
  );
}

function bbox(o: SceneObject, L: SceneLayout, pr: Proj): { x: number; y: number; w: number; h: number } {
  const { P } = pr;
  if (o.kind === "flowers") {
    const f = o as FlowerLayout; let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const b of f.blooms) { const [x, y] = P(b.x, b.y, b.z); const r = b.r * pr.s; x1 = Math.min(x1, x - r); x2 = Math.max(x2, x + r); y1 = Math.min(y1, y - r); y2 = Math.max(y2, y + r); }
    if (!Number.isFinite(x1)) { const [x, y] = P(o.x, 0, o.z); return { x: x - 20, y: y - 20, w: 40, h: 40 }; }
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  if (o.kind === "stage") { const [xl, yf] = P(-o.w / 2, 0, 0), [xr, yb] = P(o.w / 2, 0, o.d); return { x: xl, y: yb, w: xr - xl, h: yf - yb + L.stage.h * pr.s }; }
  const [xl, yb] = P(o.x - o.w / 2, 0, o.z), [xr, yt] = P(o.x + o.w / 2, o.h, o.z);
  return { x: xl, y: yt, w: xr - xl, h: yb - yt };
}

export interface Scene2DProps {
  design: DesignV2;
  selected?: string | null;
  interactive?: boolean;
  bloomCap?: number;
  warnIds?: Set<string>;
  onSelect?: (id: string | null) => void;
  onCommit?: (next: DesignV2, id: string) => void;
  className?: string;
}

type Gesture = { kind: "move"; id: string; start: [number, number]; delta: [number, number]; target: AnyAnchor | null } | { kind: "resize"; id: string; start: [number, number]; preview: DesignV2 };

export const Scene2D = forwardRef<SVGSVGElement, Scene2DProps>(function Scene2D({ design, selected = null, interactive = false, bloomCap, warnIds, onSelect, onCommit, className }, ref) {
  const p = `s2d${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [g, setG] = useState<Gesture | null>(null);
  const shown = g?.kind === "resize" ? g.preview : design;
  const L = useMemo(() => layoutScene(shown, { bloomCap }), [shown, bloomCap]);
  const pr = useMemo(() => projection(shown), [shown]);
  const objects = useMemo(() => sceneObjects(L), [L]);
  const lc = LIGHT_COLOR[L.lighting], lo = LIGHT_OPACITY[L.lighting];
  const dim = L.lighting === "ambient" || L.lighting === "accent";

  const toSvg = (e: { clientX: number; clientY: number }): [number, number] => {
    const svg = svgRef.current; if (!svg) return [0, 0];
    const r = svg.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * VB_W, ((e.clientY - r.top) / r.height) * VB_H];
  };
  const anchorScreen = (id: string) => anchorsFor(design, id).map(a => ({ a, pt: pr.P(a.x, a.y, a.z) }));

  const startMove = (e: RPointerEvent, o: SceneObject) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelect?.(o.sourceId);
    if (!o.movable) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setG({ kind: "move", id: o.sourceId, start: toSvg(e), delta: [0, 0], target: null });
  };
  const startResize = (e: RPointerEvent, id: string) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setG({ kind: "resize", id, start: toSvg(e), preview: design });
  };
  const onMove = (e: RPointerEvent) => {
    if (!g) return;
    const [x, y] = toSvg(e);
    if (g.kind === "move") {
      const delta: [number, number] = [x - g.start[0], y - g.start[1]];
      const o = objects.find(o => o.sourceId === g.id && !o.mirrored);
      let target: AnyAnchor | null = null;
      if (o) {
        const [ox, oy] = pr.P(o.x, 0, o.z); const px = ox + delta[0], py = oy + delta[1]; let best = Infinity;
        for (const { a, pt } of anchorScreen(g.id)) { const dd = Math.hypot(pt[0] - px, pt[1] - py); if (dd < best) { best = dd; target = a.anchor; } }
      }
      setG({ ...g, delta, target });
    } else {
      const dx = (x - g.start[0]) / pr.s, dy = -(y - g.start[1]) / pr.s;
      setG({ ...g, preview: resizeObject(design, g.id, dx, dy) });
    }
  };
  const onUp = () => {
    if (!g) return;
    if (g.kind === "move") { if (g.target && g.target !== currentAnchor(design, g.id) && Math.hypot(...g.delta) > 4) onCommit?.(moveObject(design, g.id, g.target), g.id); }
    else if (g.preview !== design) onCommit?.(g.preview, g.id);
    setG(null);
  };
  const onKey = (e: RKeyboardEvent, o: SceneObject) => {
    if (!interactive) return;
    const keys: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
    const dir = keys[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(o.sourceId); return; }
    if (!dir) return;
    e.preventDefault();
    onSelect?.(o.sourceId);
    if (e.shiftKey && o.resizable) { const step = dir === "right" || dir === "up" ? 10 : -10; onCommit?.(resizeObject(design, o.sourceId, dir === "left" || dir === "right" ? step : 0, dir === "up" || dir === "down" ? step : 0), o.sourceId); return; }
    if (!o.movable) return;
    const next = stepAnchor(design, o.sourceId, dir);
    if (next) onCommit?.(moveObject(design, o.sourceId, next), o.sourceId);
  };

  const objProps = (o: SceneObject) => interactive ? {
    tabIndex: 0, role: "button", "aria-label": tr(`${o.label}${o.mirrored ? " (نسخة متماثلة)" : ""}${o.movable ? " — اسحبي أو استخدمي الأسهم للتحريك" : ""}${o.resizable ? "، Shift مع الأسهم لتغيير المقاس" : ""}`),
    "aria-pressed": selected === o.sourceId, className: `s2d-obj${o.movable ? " movable" : ""}`,
    onPointerDown: (e: RPointerEvent) => startMove(e, o), onKeyDown: (e: RKeyboardEvent) => onKey(e, o),
  } : {};

  const render = (o: SceneObject) => {
    const moving = g?.kind === "move" && g.id === o.sourceId && !o.mirrored;
    const tf = moving ? `translate(${g.delta[0]} ${g.delta[1]})` : undefined;
    let body: JSX.Element | null = null;
    if (o.kind === "backdrop") body = <Backdrop L={L} pr={pr} p={p} />;
    else if (o.kind === "arch") { const a = o as ArchLayout; body = <path d={archPath(a, pr)} fill="none" stroke={colorVar(a.arch.color)} strokeWidth={Math.max(5, 12 * pr.s)} strokeLinecap="round" />; }
    else if (o.kind === "sofa") body = <Sofa L={L} pr={pr} p={p} />;
    else if (o.kind === "prop") body = <PropShape o={o as SceneLayout["props"][number]} pr={pr} />;
    else if (o.kind === "flowers") body = <Flowers f={o as FlowerLayout} pr={pr} p={p} />;
    const warn = warnIds?.has(o.sourceId);
    return <g key={o.id} transform={tf} opacity={moving ? 0.75 : 1} {...objProps(o)}>{body}{warn && (() => { const bb = bbox(o, L, pr); return <circle cx={bb.x + bb.w} cy={bb.y} r="7" fill="var(--decor-scene-9)" stroke="var(--decor-stroke-6)" aria-hidden />; })()}</g>;
  };

  const sel = selected ? (selected === "stage" ? L.stage : objects.find(o => o.sourceId === selected && !o.mirrored)) : null;
  const selBox = sel ? bbox(sel, L, pr) : null;

  return (
    <svg ref={el => { svgRef.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; }} viewBox={`0 0 ${VB_W} ${VB_H}`} role="img" aria-label={tr("رسم توضيحي لتصوّرك")} xmlns="http://www.w3.org/2000/svg" className={className}
      onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setG(null)} onPointerDown={() => interactive && onSelect?.(null)}>
      <FlowerDefs p={p} />
      <rect width={VB_W} height={VB_H} fill={dim ? "var(--decor-scene-3)" : "var(--decor-scene-7)"} />
      <rect x="0" y={pr.y0 + L.stage.h * pr.s} width={VB_W} height={VB_H} fill="var(--decor-scene-4)" />
      {[210, 160, 110].map(r => <ellipse key={r} cx={VB_W / 2} cy={pr.y0 - 110} rx={r * 1.5} ry={r} fill={lc} opacity={lo} pointerEvents="none" />)}
      <g {...(interactive ? { tabIndex: 0, role: "button", "aria-label": tr("المسرح — Shift مع الأسهم لتغيير المقاس"), "aria-pressed": selected === "stage", className: "s2d-obj", onPointerDown: (e: RPointerEvent) => { e.stopPropagation(); onSelect?.("stage"); }, onKeyDown: (e: RKeyboardEvent) => onKey(e, L.stage) } : {})}><StageShape L={L} pr={pr} /></g>
      {objects.map(render)}
      {L.lighting === "accent" && <g pointerEvents="none">{[-0.28, 0, 0.28].map(f => { const [x] = pr.P(f * L.stage.w, 0, 0); const [, yb] = pr.P(0, 0, L.stage.d * 0.5); return <path key={f} d={`M${x - 8} 0 L${x + 8} 0 L${x + 60} ${yb} L${x - 60} ${yb} Z`} fill={`url(#${p}-spot)`} />; })}</g>}
      {L.lighting !== "ambient" && <path d={`M${pr.P(-L.stage.w * 0.4, 0, 0)[0]} ${pr.y0 - 4} C${VB_W * 0.36} ${pr.y0 - 16} ${VB_W * 0.64} ${pr.y0 - 16} ${pr.P(L.stage.w * 0.4, 0, 0)[0]} ${pr.y0 - 4}`} fill="none" stroke={lc} strokeWidth="3" opacity={L.lighting === "accent" ? 0.95 : 0.5} pointerEvents="none" />}
      {g?.kind === "move" && anchorScreen(g.id).map(({ a, pt }) => <circle key={a.anchor} cx={pt[0]} cy={pt[1]} r={a.anchor === g.target ? 8 : 5} fill={a.anchor === g.target ? "var(--decor-gold)" : "var(--decor-scene-12)"} stroke="var(--decor-scene-0)" strokeWidth="1.5" pointerEvents="none" />)}
      {interactive && selBox && sel && (
        <g>
          <rect x={selBox.x - 4} y={selBox.y - 4} width={selBox.w + 8} height={selBox.h + 8} fill="none" stroke="var(--decor-gold)" strokeWidth="1.6" strokeDasharray="5 4" pointerEvents="none" />
          {sel.resizable && <g className="s2d-handle" role="slider" aria-label={tr(`تغيير مقاس ${sel.label}`)} aria-valuetext={sel.kind === "flowers" ? `${Math.round((sel as FlowerLayout).group.scale * 100)}%` : tr(`${Math.round(sel.w)} سم`)} tabIndex={-1} onPointerDown={e => startResize(e, sel.sourceId)}>
            <circle cx={selBox.x + selBox.w + 4} cy={selBox.y - 4} r="12" fill="transparent" />
            <rect x={selBox.x + selBox.w - 2} y={selBox.y - 10} width="12" height="12" rx="2" fill="var(--decor-scene-12)" stroke="var(--decor-gold)" strokeWidth="2" />
          </g>}
        </g>
      )}
    </svg>
  );
});
