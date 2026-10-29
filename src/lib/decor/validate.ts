/**
 * Visual/spatial validation. Passing never means the design is buildable —
 * the coordinator and partner confirm execution.
 */
import { layoutScene, type SceneLayout, type SceneObject, type Box } from "./layout";
import { LIMITS, type DesignV2 } from "./schema";

export interface Issue { code: string; level: "error" | "warning"; objectId: string; message: string }

const overlaps = (a: Box, b: Box, pad = 0) =>
  Math.abs(a.x - b.x) * 2 < a.w + b.w - pad && Math.abs(a.z - b.z) * 2 < a.d + b.d - pad;

const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

export function validateDesign(d: DesignV2, L: SceneLayout = layoutScene(d)): Issue[] {
  const out: Issue[] = [];
  const W = d.stage.width, D = d.stage.depth;
  const range = (ok: boolean, objectId: string, message: string) => { if (!ok) out.push({ code: "range", level: "error", objectId, message }); };
  range(inRange(W, LIMITS.stageWidth) && inRange(D, LIMITS.stageDepth) && inRange(d.stage.height, LIMITS.stageHeight), "stage", "مقاسات المسرح خارج الحدود المسموحة");
  range(inRange(d.sofa.width, LIMITS.sofaWidth), "sofa", "عرض الكنب خارج الحدود المسموحة");
  range(inRange(d.backdrop.height, LIMITS.backdropHeight), "backdrop", "ارتفاع الخلفية خارج الحدود المسموحة");
  for (const a of d.arches) range(inRange(a.width, LIMITS.archWidth) && inRange(a.height, LIMITS.archHeight), a.id, "مقاس القوس خارج الحدود المسموحة");
  for (const g of d.flowers.groups) range(inRange(g.scale, LIMITS.flowerScale) && g.colors.length >= 1 && g.colors.length <= LIMITS.maxGroupColors, g.id, "حجم أو ألوان مجموعة الورد خارج الحدود");
  if (d.arches.length > LIMITS.maxArches) out.push({ code: "count", level: "error", objectId: "backdrop", message: `الحد الأعلى ${LIMITS.maxArches} أقواس` });
  if (d.props.length > LIMITS.maxProps) out.push({ code: "count", level: "error", objectId: "stage", message: `الحد الأعلى ${LIMITS.maxProps} قطع ديكور` });
  if (d.flowers.groups.length > LIMITS.maxGroups) out.push({ code: "count", level: "error", objectId: "stage", message: `الحد الأعلى ${LIMITS.maxGroups} مجموعات ورد` });

  const ground: SceneObject[] = [L.sofa, ...L.props, ...L.flowers.filter(f => f.group.anchor !== "arch" || f.arch)];
  for (const o of [...ground, ...L.arches]) {
    if (o.kind === "flowers" && (o as typeof L.flowers[number]).arch) continue;
    const off = o.x - o.w / 2 < -W / 2 - 0.5 || o.x + o.w / 2 > W / 2 + 0.5 || o.z - o.d / 2 < -0.5 || o.z + o.d / 2 > D + 0.5;
    if (off) out.push({ code: "offstage", level: "error", objectId: o.sourceId, message: `${o.label} يطلع برّا المسرح — كبّري المسرح أو صغّري القطعة` });
  }
  for (const f of L.flowers) if (f.group.anchor === "arch" && !f.arch && !f.mirrored) out.push({ code: "noarch", level: "error", objectId: f.sourceId, message: "ورد القوس يحتاج قوس — أضيفي قوس من تبويب الخلفية" });
  for (const a of L.arches) {
    if (a.w > L.backdrop.w) out.push({ code: "arch-wide", level: "warning", objectId: a.id, message: "القوس أعرض من الخلفية" });
    if (a.h > d.backdrop.height + 60) out.push({ code: "arch-tall", level: "warning", objectId: a.id, message: "القوس أعلى من الخلفية بشكل واضح" });
    if (a.arch.style !== "moon" && a.h < a.w / 2) out.push({ code: "arch-low", level: "warning", objectId: a.id, message: "ارتفاع القوس أقل من نصف عرضه، بيبان مضغوط" });
  }
  for (let i = 0; i < L.arches.length; i++) for (let j = i + 1; j < L.arches.length; j++)
    if (overlaps(L.arches[i], L.arches[j])) out.push({ code: "overlap", level: "warning", objectId: L.arches[j].id, message: `${L.arches[j].label} متداخل مع ${L.arches[i].label}` });

  const solids: SceneObject[] = [L.sofa, ...L.props, ...L.flowers.filter(f => !f.arch && !f.group.anchor.startsWith("back"))];
  const seen = new Set<string>();
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
    const a = solids[i], b = solids[j];
    if (a.sourceId === b.sourceId) continue;
    if (!overlaps(a, b, 2)) continue;
    const key = [a.sourceId, b.sourceId].sort().join("|");
    if (seen.has(key)) continue; seen.add(key);
    out.push({ code: "overlap", level: "warning", objectId: b.sourceId, message: `${b.label} متداخل مع ${a.label}` });
  }
  // back flowers vs. sofa (shallow stages)
  for (const f of L.flowers.filter(f => f.group.anchor.startsWith("back")))
    if (overlaps(f, L.sofa, 2)) out.push({ code: "overlap", level: "warning", objectId: f.sourceId, message: `${f.label} متداخل مع الكنب — زيدي عمق المسرح` });
  if (L.bloomCount >= L.bloomCap) out.push({ code: "cap", level: "warning", objectId: "stage", message: "الكثافة عالية، المعاينة تعرض عدد أقل من الورد الفعلي" });
  return dedupe(out);
}

function dedupe(list: Issue[]) {
  const s = new Set<string>();
  return list.filter(i => { const k = `${i.code}:${i.objectId}:${i.message}`; if (s.has(k)) return false; s.add(k); return true; });
}

export const hasErrors = (issues: Issue[]) => issues.some(i => i.level === "error");
export const errorsFor = (issues: Issue[], id: string) => issues.filter(i => i.objectId === id && i.level === "error");
