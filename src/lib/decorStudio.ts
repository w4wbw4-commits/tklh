import { CATALOG } from "@/data/tklhCatalog";
export type ColorKey = keyof typeof COL;
export interface Studio { base: string; flowers: ColorKey[]; sofa: ColorKey; back: ColorKey; spread: keyof typeof SPREAD; density: keyof typeof DENS; sofaPos: keyof typeof SOFAPOS; light: keyof typeof LIGHT; notes: string }
export interface DecorCall { id: string; token: string; slot: string }
export const COL = {white:{n:"أبيض",hex:"var(--decor-white)"}, beige:{n:"بيج",hex:"var(--decor-beige)"}, pink:{n:"وردي",hex:"var(--decor-pink)"}, blush:{n:"وردي فاتح",hex:"var(--decor-blush)"}, fuchsia:{n:"فوشي",hex:"var(--decor-fuchsia)"}, red:{n:"أحمر",hex:"var(--decor-red)"}, peach:{n:"خوخي",hex:"var(--decor-peach)"}, purple:{n:"ليلكي",hex:"var(--decor-purple)"}, blue:{n:"أزرق",hex:"var(--decor-blue)"}, green:{n:"أخضر",hex:"var(--decor-green)"}, sage:{n:"سيج",hex:"var(--decor-sage)"}, gold:{n:"ذهبي",hex:"var(--decor-gold)"}, black:{n:"أسود",hex:"var(--decor-black)"}, wood:{n:"خشبي",hex:"var(--decor-wood)"}, gray:{n:"رمادي",hex:"var(--decor-gray)"}, nude:{n:"نود",hex:"var(--decor-nude)"}, olive:{n:"زيتي",hex:"var(--decor-olive)"}};
export const FLOWER_KEYS = ["white","blush","pink","fuchsia","red","peach","purple","blue","green"] as const;
export const SOFA_KEYS = ["white","beige","nude","gray","olive"] as const;
export const BACK_KEYS = ["white","beige","blush","sage","black"] as const;
export const SPREAD = {both:"الورد على الجهتين", right:"الورد يمين", left:"الورد يسار", full:"على طول الكوشة"};
export const DENS = {soft:"ناعم", mid:"متوسط", full:"مليان"};
export const LIGHT = {warm:"دافية", white:"بيضاء", dim:"خافتة رومانسية"};
export const SOFAPOS = {center:"بالنص", right:"يمين", left:"يسار"};
export const CALLS = ["اليوم بعد العصر","اليوم بعد المغرب","بكرة الصبح","بكرة بعد المغرب"];
export function studioText(st: Studio){ return `ورد ${st.flowers.map(c => COL[c].n).join(" و")} · كنب ${COL[st.sofa].n} · خلفية ${COL[st.back].n} · ${SPREAD[st.spread]} (${DENS[st.density]}) · الكنب ${SOFAPOS[st.sofaPos]} · إضاءة ${LIGHT[st.light]}`; }
export function rng(seed: string){ let a = 0; for (const ch of String(seed)) a = (a * 31 + ch.charCodeAt(0)) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function visSVG(st: Studio, k?: { id: string; tags: string[] }){ const tags = (k && k.tags) || []; const R = rng((k && k.id) || "x");
  const back = COL[st.back].hex, sofa = COL[st.sofa].hex, darkBack = st.back === "black";
  const fl = st.flowers.length ? st.flowers.map(c => COL[c].hex) : [COL.blush.hex, COL.white.hex];
  const lc = {warm:"var(--decor-scene-11)", white:"var(--decor-scene-12)", dim:"var(--decor-scene-5)"}[st.light], lo = {warm:.18, white:.14, dim:.1}[st.light];
  let s = `<svg viewBox="0 0 600 360" role="img" aria-label="رسم توضيحي لتصوّرك" xmlns="http://www.w3.org/2000/svg"><rect width="600" height="360" fill="${st.light === "dim" ? "var(--decor-scene-3)" : "var(--decor-scene-7)"}"/>`;
  s += `<rect x="0" y="292" width="600" height="68" fill="var(--decor-scene-4)"/>`;
  [210, 160, 110].forEach((r, i) => { s += `<ellipse cx="300" cy="170" rx="${r * 1.5}" ry="${r}" fill="${lc}" opacity="${lo}"/>`; });
  // backdrop shape follows the base kosha
  if (tags.includes("arches")){ s += `<path d="M110 262 V140 A190 120 0 0 1 490 140 V262 Z" fill="${back}" stroke="var(--decor-stroke-0)"/><path d="M160 262 V150 A140 92 0 0 1 440 150 V262" fill="none" stroke="var(--decor-stroke-1)" stroke-width="10"/>`; }
  else if (tags.includes("wave")){ s += `<path d="M80 262 V120 C150 60 210 150 300 90 C390 30 450 140 520 100 V262 Z" fill="${back}" stroke="var(--decor-stroke-0)"/><path d="M110 262 V150 C170 100 230 170 300 125 C370 80 430 165 490 135 V262" fill="none" stroke="var(--decor-stroke-2)" stroke-width="8"/>`; }
  else if (tags.includes("frames")){ s += `<rect x="100" y="70" width="400" height="192" fill="${back}" stroke="var(--decor-stroke-3)"/>` + [[160,96,110,150],[250,80,120,170],[350,100,100,150]].map(([x,y,w,h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="var(--decor-scene-0)" stroke-width="7"/>`).join(""); }
  else { s += `<rect x="90" y="60" width="420" height="202" fill="${back}" stroke="var(--decor-stroke-3)"/>`; for (let x = 104; x < 510; x += 16) s += `<line x1="${x}" y1="60" x2="${x}" y2="262" stroke="${darkBack ? "var(--decor-stroke-4)" : "var(--decor-stroke-5)"}" stroke-width="2"/>`; }
  if (tags.includes("lighting")) s += `<path d="M120 252 C200 236 400 236 480 252" fill="none" stroke="${lc}" stroke-width="4" opacity=".9"/>`;
  // stage
  s += `<rect x="70" y="262" width="460" height="22" rx="3" fill="var(--decor-scene-8)" stroke="var(--decor-stroke-0)"/><rect x="110" y="284" width="380" height="10" fill="var(--decor-scene-6)"/>`;
  // flowers behind sofa
  const counts = {soft:16, mid:30, full:52}[st.density];
  const zones = st.spread === "both" ? [[96,200],[400,504]] : st.spread === "right" ? [[380,508]] : st.spread === "left" ? [[92,220]] : [[84,516]];
  const weights = fl.length === 1 ? [1] : fl.length === 2 ? [.62,.38] : [.5,.3,.2];
  const pickC = () => { let r = R(), acc = 0; for (let i = 0; i < weights.length; i++){ acc += weights[i]; if (r <= acc) return fl[i]; } return fl[0]; };
  const fls: number[][] = []; zones.forEach(([a, b]) => { const n = Math.round(counts * (b - a) / 220); for (let i = 0; i < n; i++){ const x = a + R() * (b - a); const yy = 262 - Math.pow(R(), 1.6) * (st.density === "full" ? 120 : st.density === "mid" ? 92 : 64); fls.push([x, yy, 7 + R() * 9]); } });
  fls.forEach(([x, y, r]) => { if (R() < .45) s += `<ellipse cx="${x + 8}" cy="${y + 4}" rx="${r * .9}" ry="${r * .45}" fill="var(--decor-scene-1)" opacity=".85" transform="rotate(${-30 + R() * 60} ${x + 8} ${y + 4})"/>`; });
  fls.sort((a, b) => a[1] - b[1]).forEach(([x, y, r]) => { const c = pickC(); s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${c}" stroke="var(--decor-stroke-0)" stroke-width=".8"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * .38).toFixed(1)}" fill="var(--decor-stroke-1)"/>`; });
  // sofa
  const cx = {center:300, right:380, left:220}[st.sofaPos];
  s += `<g><rect x="${cx - 92}" y="196" width="184" height="44" rx="20" fill="${sofa}" stroke="var(--decor-stroke-6)"/><rect x="${cx - 100}" y="226" width="200" height="30" rx="10" fill="${sofa}" stroke="var(--decor-stroke-7)"/><rect x="${cx - 108}" y="214" width="24" height="44" rx="10" fill="${sofa}" stroke="var(--decor-stroke-7)"/><rect x="${cx + 84}" y="214" width="24" height="44" rx="10" fill="${sofa}" stroke="var(--decor-stroke-7)"/><line x1="${cx - 86}" y1="258" x2="${cx - 86}" y2="264" stroke="var(--decor-scene-2)" stroke-width="3"/><line x1="${cx + 86}" y1="258" x2="${cx + 86}" y2="264" stroke="var(--decor-scene-2)" stroke-width="3"/></g>`;
  if (st.density !== "soft" && st.spread === "full") for (let i = 0; i < 14; i++){ const x = 92 + i * 30 + R() * 10; s += `<circle cx="${x}" cy="${266 + R() * 6}" r="${6 + R() * 4}" fill="${pickC()}" stroke="var(--decor-stroke-0)" stroke-width=".8"/>`; }
  if (tags.includes("candles")) [140, 170, 430, 460].forEach(x => { s += `<rect x="${x}" y="246" width="8" height="16" fill="var(--decor-scene-10)" stroke="var(--decor-stroke-8)"/><ellipse cx="${x + 4}" cy="243" rx="2.5" ry="4" fill="var(--decor-scene-9)"/>`; });
  return s + `</svg>`; }

export function defaultStudio(base: string): Studio {
 const item = CATALOG.decor.find(x => x.id === base);
 const flowers = (item?.colors ?? []).map(c => c === "pink" ? "blush" : c).filter((c): c is typeof FLOWER_KEYS[number] => FLOWER_KEYS.some(k => k === c)).slice(0,3);
 return { base, flowers: flowers.length ? flowers : ["blush", "white"], sofa: "beige", back: "white", spread: "both", density: "mid", sofaPos: "center", light: "warm", notes: "" };
}
