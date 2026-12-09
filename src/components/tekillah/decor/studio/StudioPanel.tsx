import { tr } from "@/design/studioEn";
import { Plus, Trash2, Check } from "lucide-react";
import { catalogImg } from "@/design/images";
import { Button } from "@/components/ui/button";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Textarea } from "@/components/ui/textarea";
import { assetUrl } from "@/data/tklhCatalog";
import { COL, type ColorKey } from "@/lib/decorStudio";
import { num } from "@/lib/tklhPackages";
import {
  LIMITS, L_STAGE, L_FLOOR, L_BACKDROP, L_BACK_MAT, L_ARCH, L_ARCH_ANCHOR, L_SOFA, L_SOFA_MAT, L_SOFA_ANCHOR, L_PROP, L_PROP_ANCHOR,
  L_FLOWER, L_FLOWER_ANCHOR, L_DENSITY, L_SYMMETRY, L_LIGHT, FLOWER_COLORS, SOFA_COLORS, BACKDROP_COLORS, ARCH_COLORS, PROP_KINDS,
  COORDINATOR_NOTE, presetCards, presetFor, newId, moveObject, tryEdit,
  type DesignV2, type FlowerGroup, type AnyAnchor,
} from "@/lib/decor";

export type StudioTab = "stage" | "backdrop" | "sofa" | "flowers" | "light";
export const TABS: { id: StudioTab; label: string }[] = [
  { id: "stage", label: "المسرح" }, { id: "backdrop", label: "الخلفية" }, { id: "sofa", label: "الكنب" }, { id: "flowers", label: "الورد" }, { id: "light", label: "الإضاءة" },
];

export interface PanelApi {
  design: DesignV2;
  originalBase: string;
  selected: string | null;
  update: (fn: (d: DesignV2) => DesignV2, coalesce?: string) => void;
  rebaseTo: (id: string) => void;
  select: (id: string | null) => void;
  notify: (msg: string) => void;
}

const Badge = () => <span className="ks-badge" title={tr(COORDINATOR_NOTE)}>{tr("يؤكده المنسق")}</span>;

function Choice<K extends string>({ title, values, value, onChange, base, badgeFor }: { title: string; values: Record<K, string>; value: K; onChange: (v: K) => void; base?: K; badgeFor?: (k: K) => boolean }) {
  return (
    <fieldset className="ks-field">
      <legend>{title}</legend>
      <div className="ks-chips">
        {(Object.keys(values) as K[]).map(k => (
          <Button key={k} type="button" size="sm" variant={value === k ? "default" : "outline"} aria-pressed={value === k} onClick={() => onChange(k)}>
            {tr(values[k])}{(badgeFor ? badgeFor(k) : base !== undefined && k !== base) && <Badge />}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function Colors({ title, colors, selected, onPick, multi }: { title: string; colors: readonly ColorKey[]; selected: ColorKey[]; onPick: (c: ColorKey) => void; multi?: boolean }) {
  return (
    <fieldset className="ks-field">
      <legend>{title}{multi && <small>{" " + tr("· لين 3 ألوان، الأول هو الأساسي")}</small>}</legend>
      <div className="ks-colors">
        {colors.map(c => {
          const on = selected.includes(c);
          return (
            <Button key={c} type="button" variant="ghost" className="ks-color" aria-label={`${title}: ${tr(COL[c].n)}`} aria-pressed={on} onClick={() => onPick(c)}>
              <span className={`decor-swatch color-${c} ${on ? "selected" : ""}`}>{on ? (multi && selected.length > 1 ? selected.indexOf(c) + 1 : <Check size={13} />) : null}</span>
              <small>{tr(COL[c].n)}</small>
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Range({ label, value, range, step = 10, unit = tr("سم"), onChange, pending, format }: { label: string; value: number; range: readonly [number, number]; step?: number; unit?: string; onChange: (v: number) => void; pending?: boolean; format?: (v: number) => string }) {
  return (
    <div className="ks-range">
      <div><span>{label}{pending && <Badge />}</span><strong dir="ltr">{format ? format(value) : `${value} ${unit}`}</strong></div>
      <SliderPrimitive.Root dir="ltr" className="relative flex w-full touch-none select-none items-center py-2" min={range[0]} max={range[1]} step={step} value={[value]} onValueChange={([v]) => onChange(v)}>
        <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-secondary/80 border border-border/60"><SliderPrimitive.Range className="absolute h-full bg-primary" /></SliderPrimitive.Track>
        <SliderPrimitive.Thumb aria-label={label} className="block h-6 w-6 rounded-full border-2 border-primary bg-background shadow-md ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 focus-visible:ring-offset-2" />
      </SliderPrimitive.Root>
    </div>
  );
}

const toggleColor = (list: ColorKey[], c: ColorKey, max = 3) => list.includes(c) ? (list.length > 1 ? list.filter(x => x !== c) : list) : list.length < max ? [...list, c] : list;

function anchorEdit(api: PanelApi, id: string, anchor: AnyAnchor) {
  const next = moveObject(api.design, id, anchor);
  const r = tryEdit(api.design, next, id);
  if (r.ok) api.update(() => r.design); else api.notify(tr(r.message));
}

function StageTab({ api }: { api: PanelApi }) {
  const d = api.design, base = presetFor(d.baseKosha, d.id);
  const cards = presetCards();
  const original = cards.find(c => c.id === api.originalBase)?.price ?? 0;
  return (
    <>
      <fieldset className="ks-field">
        <legend>{tr("الأساس (تنسيق حقيقي من مزودينا)")}</legend>
        <div className="ks-bases">
          {cards.map(k => {
            const diff = k.price - original;
            return (
              <Button key={k.id} type="button" variant="ghost" className={`ks-base ${d.baseKosha === k.id ? "selected" : ""}`} aria-pressed={d.baseKosha === k.id} aria-label={tr(`كوشة ${k.code}`)} onClick={() => api.rebaseTo(k.id)}>
                <img {...catalogImg(k.img, "thumb")} alt={tr(k.desc, "Kosha design")} />
                <strong>{k.code}</strong>
                <span className={diff < 0 ? "decor-lower" : diff > 0 ? "decor-higher" : "pkg-gold"}>{api.originalBase === k.id ? tr("الحالية") : diff === 0 ? tr("نفس السعر") : `${diff > 0 ? "+" : "−"}${num(Math.abs(diff))}`}</span>
              </Button>
            );
          })}
        </div>
        <p className="ks-hint">{tr("اختيار أساس ثاني يغيّر هيكل التنسيق ويحافظ على ألوانك وترتيبك.")}</p>
      </fieldset>
      <Choice title={tr("نوع المسرح")} values={L_STAGE} value={d.stage.type} base={base.stage.type} onChange={type => api.update(x => ({ ...x, stage: { ...x.stage, type } }))} />
      <Range label={tr("عرض المسرح")} value={d.stage.width} range={LIMITS.stageWidth} pending={d.stage.width !== base.stage.width} onChange={width => api.update(x => ({ ...x, stage: { ...x.stage, width } }), "stage.width")} />
      <Range label={tr("عمق المسرح")} value={d.stage.depth} range={LIMITS.stageDepth} pending={d.stage.depth !== base.stage.depth} onChange={depth => api.update(x => ({ ...x, stage: { ...x.stage, depth } }), "stage.depth")} />
      <Range label={tr("ارتفاع المسرح")} value={d.stage.height} range={LIMITS.stageHeight} step={5} pending={d.stage.height !== base.stage.height} onChange={height => api.update(x => ({ ...x, stage: { ...x.stage, height } }), "stage.height")} />
      <Choice title={tr("الأرضية")} values={L_FLOOR} value={d.stage.floor} base={base.stage.floor} onChange={floor => api.update(x => ({ ...x, stage: { ...x.stage, floor } }))} />
      <p className="ks-note">{tr(COORDINATOR_NOTE)}{" " + tr("لأي تغيير في نوع المسرح أو مقاساته أو أرضيته.")}</p>
    </>
  );
}

function BackdropTab({ api }: { api: PanelApi }) {
  const d = api.design, base = presetFor(d.baseKosha, d.id);
  return (
    <>
      <Choice title={tr("نوع الخلفية")} values={L_BACKDROP} value={d.backdrop.kind} base={base.backdrop.kind} onChange={kind => api.update(x => ({ ...x, backdrop: { ...x.backdrop, kind } }))} />
      <Colors title={tr("لون الخلفية")} colors={BACKDROP_COLORS} selected={[d.backdrop.color]} onPick={color => api.update(x => ({ ...x, backdrop: { ...x.backdrop, color } }))} />
      <Choice title={tr("خامة الخلفية")} values={L_BACK_MAT} value={d.backdrop.material} base={base.backdrop.material} onChange={material => api.update(x => ({ ...x, backdrop: { ...x.backdrop, material } }))} />
      <Range label={tr("ارتفاع الخلفية")} value={d.backdrop.height} range={LIMITS.backdropHeight} pending={d.backdrop.height !== base.backdrop.height} onChange={height => api.update(x => ({ ...x, backdrop: { ...x.backdrop, height } }), "backdrop.height")} />
      <h3 className="ks-sub">{tr("الأقواس")}</h3>
      {d.arches.map((a, i) => (
        <div key={a.id} className={`ks-item ${api.selected === a.id ? "selected" : ""}`} onFocus={() => api.select(a.id)}>
          <div className="ks-item-head"><strong>{tr("قوس") + " "}{i + 1}</strong><Button type="button" size="icon" variant="ghost" aria-label={tr(`حذف قوس ${i + 1}`)} onClick={() => { api.update(x => ({ ...x, arches: x.arches.filter(y => y.id !== a.id), flowers: x.arches.length === 1 ? { ...x.flowers, groups: x.flowers.groups.filter(g => g.anchor !== "arch") } : x.flowers })); api.select(null); }}><Trash2 size={16} /></Button></div>
          <Choice title={tr("الشكل")} values={L_ARCH} value={a.style} base={base.arches[i]?.style} onChange={style => api.update(x => ({ ...x, arches: x.arches.map(y => (y.id === a.id ? { ...y, style } : y)) }))} />
          <Colors title={tr("اللون")} colors={ARCH_COLORS} selected={[a.color]} onPick={color => api.update(x => ({ ...x, arches: x.arches.map(y => (y.id === a.id ? { ...y, color } : y)) }))} />
          <Choice title={tr("المكان")} values={L_ARCH_ANCHOR} value={a.anchor} onChange={anchor => anchorEdit(api, a.id, anchor)} />
          <Range label={tr("العرض")} value={a.width} range={LIMITS.archWidth} pending={!base.arches[i] || a.width !== base.arches[i].width} onChange={width => api.update(x => ({ ...x, arches: x.arches.map(y => (y.id === a.id ? { ...y, width } : y)) }), `arch.${a.id}.w`)} />
          <Range label={tr("الارتفاع")} value={a.height} range={LIMITS.archHeight} pending={!base.arches[i] || a.height !== base.arches[i].height} onChange={height => api.update(x => ({ ...x, arches: x.arches.map(y => (y.id === a.id ? { ...y, height } : y)) }), `arch.${a.id}.h`)} />
        </div>
      ))}
      {d.arches.length < LIMITS.maxArches && <Button type="button" variant="outline" className="ks-add" onClick={() => { const used = new Set(d.arches.map(a => a.anchor)); const anchor = (["center", "right", "left"] as const).find(a => !used.has(a)) ?? "center"; const id = newId("arch"); api.update(x => ({ ...x, arches: [...x.arches, { id, style: "round", color: "white", anchor, width: anchor === "center" ? 340 : 200, height: anchor === "center" ? 300 : 240 }] })); api.select(id); }}><Plus size={16} />{" " + tr("أضيفي قوس") + " "}<Badge /></Button>}
      <p className="ks-note">{tr(COORDINATOR_NOTE)}{" " + tr("لأي قوس أو خلفية أو خامة غير الأساسية. تغيير اللون مشمول.")}</p>
    </>
  );
}

function SofaTab({ api }: { api: PanelApi }) {
  const d = api.design, base = presetFor(d.baseKosha, d.id);
  return (
    <>
      <Choice title={tr("شكل الكنب")} values={L_SOFA} value={d.sofa.shape} base={base.sofa.shape} onChange={shape => api.update(x => ({ ...x, sofa: { ...x.sofa, shape } }))} />
      <Colors title={tr("لون الكنب")} colors={SOFA_COLORS} selected={[d.sofa.color]} onPick={color => api.update(x => ({ ...x, sofa: { ...x.sofa, color } }))} />
      <Choice title={tr("خامة التنجيد")} values={L_SOFA_MAT} value={d.sofa.material} base={base.sofa.material} onChange={material => api.update(x => ({ ...x, sofa: { ...x.sofa, material } }))} />
      <Choice title={tr("مكان الكنب")} values={L_SOFA_ANCHOR} value={d.sofa.anchor} onChange={anchor => anchorEdit(api, "sofa", anchor)} />
      <Range label={tr("عرض الكنب")} value={d.sofa.width} range={LIMITS.sofaWidth} pending={d.sofa.width !== base.sofa.width} onChange={width => api.update(x => ({ ...x, sofa: { ...x.sofa, width } }), "sofa.width")} />
      <h3 className="ks-sub">{tr("قطع الديكور")}</h3>
      {d.props.map(p => (
        <div key={p.id} className={`ks-item ${api.selected === p.id ? "selected" : ""}`} onFocus={() => api.select(p.id)}>
          <div className="ks-item-head"><strong>{tr(L_PROP[p.kind])}</strong><Button type="button" size="icon" variant="ghost" aria-label={tr(`حذف ${L_PROP[p.kind]}`)} onClick={() => { api.update(x => ({ ...x, props: x.props.filter(y => y.id !== p.id) })); api.select(null); }}><Trash2 size={16} /></Button></div>
          <Choice title={tr("المكان")} values={L_PROP_ANCHOR} value={p.anchor} onChange={anchor => anchorEdit(api, p.id, anchor)} />
        </div>
      ))}
      {d.props.length < LIMITS.maxProps && (
        <div className="ks-chips">{PROP_KINDS.map(kind => <Button key={kind} type="button" size="sm" variant="outline" onClick={() => { const used = new Set(d.props.map(p => p.anchor)); const anchor = (["front-right", "front-left", "mid-right", "mid-left"] as const).find(a => !used.has(a)) ?? "front-right"; const id = newId("prop"); api.update(x => ({ ...x, props: [...x.props, { id, kind, anchor }] })); api.select(id); }}><Plus size={14} /> {tr(L_PROP[kind])}</Button>)}</div>
      )}
      <p className="ks-note">{tr(COORDINATOR_NOTE)}{" " + tr("لشكل الكنب وخامته ومقاسه وأي قطعة ديكور إضافية. لون الكنب ومكانه مشمول.")}</p>
    </>
  );
}

function FlowerGlyph({ type }: { type: FlowerGroup["type"] }) {
  return <svg viewBox="-11 -11 22 22" className={`ks-glyph ks-glyph-${type}`} aria-hidden>
    {type === "rose" && <><circle r="7" fill="currentColor" /><path d="M0,0 m-1,0 a1,1 0 1,1 2,0 a2.6,2.6 0 1,1 -5.2,0 a4.2,4.2 0 1,1 8.4,0" fill="none" stroke="var(--decor-stroke-7)" strokeWidth="1" /></>}
    {type === "peony" && Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx={Math.cos(i * 0.7) * 5.5} cy={Math.sin(i * 0.7) * 5.5} rx="4.4" ry="3.2" fill="currentColor" stroke="var(--decor-stroke-3)" strokeWidth=".5" />)}
    {type === "hydrangea" && [[0, 0], [-4.6, -2.6], [4.6, -2.6], [-4.6, 2.6], [4.6, 2.6], [0, -5.4], [0, 5.4]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`} fill="currentColor"><circle cy="-1.3" r="1.3" /><circle cx="1.3" r="1.3" /><circle cy="1.3" r="1.3" /><circle cx="-1.3" r="1.3" /></g>)}
    {type === "babyBreath" && <>{[[-7, -6], [-3, -8], [2, -9], [6, -6], [8, -1], [-8, 0]].map(([x, y], i) => <g key={i}><path d={`M0,9 L${x},${y}`} stroke="var(--decor-scene-1)" strokeWidth=".6" /><circle cx={x} cy={y} r="1.6" fill="currentColor" /></g>)}</>}
    {type === "mixed" && <><circle cx="-4" cy="2" r="5" fill="currentColor" opacity=".8" /><circle cx="4" cy="-2" r="5" fill="currentColor" /><circle cx="3" cy="5" r="3" fill="currentColor" opacity=".6" /></>}
  </svg>;
}

function FlowersTab({ api }: { api: PanelApi }) {
  const d = api.design;
  const setGroup = (id: string, patch: Partial<FlowerGroup>, coalesce?: string) => api.update(x => ({ ...x, flowers: { ...x.flowers, groups: x.flowers.groups.map(g => (g.id === id ? { ...g, ...patch } : g)) } }), coalesce);
  return (
    <>
      <Choice title={tr("التوزيع")} values={L_SYMMETRY} value={d.flowers.symmetry} onChange={symmetry => api.update(x => ({ ...x, flowers: { ...x.flowers, symmetry } }))} />
      {d.flowers.groups.map((g, i) => (
        <div key={g.id} className={`ks-item ${api.selected === g.id ? "selected" : ""}`} onFocus={() => api.select(g.id)}>
          <div className="ks-item-head"><strong>{tr("مجموعة ورد") + " "}{i + 1}</strong>{d.flowers.groups.length > 1 && <Button type="button" size="icon" variant="ghost" aria-label={tr(`حذف مجموعة ورد ${i + 1}`)} onClick={() => { api.update(x => ({ ...x, flowers: { ...x.flowers, groups: x.flowers.groups.filter(y => y.id !== g.id) } })); api.select(null); }}><Trash2 size={16} /></Button>}</div>
          <fieldset className="ks-field">
            <legend>{tr("نوع الورد")}</legend>
            <div className="ks-flower-types">
              {(Object.keys(L_FLOWER) as FlowerGroup["type"][]).map(t => (
                <Button key={t} type="button" variant="ghost" className={`ks-flower ${g.type === t ? "selected" : ""}`} aria-pressed={g.type === t} onClick={() => setGroup(g.id, { type: t })} style={{ color: COL[g.colors[0] ?? "blush"].hex }}>
                  <FlowerGlyph type={t} /><small>{tr(L_FLOWER[t])}</small>{t !== "mixed" && <Badge />}
                </Button>
              ))}
            </div>
          </fieldset>
          <Colors title={tr("الألوان")} colors={FLOWER_COLORS} selected={g.colors} multi onPick={c => setGroup(g.id, { colors: toggleColor(g.colors, c) })} />
          <Choice title={tr("الكثافة")} values={L_DENSITY} value={g.density} onChange={density => setGroup(g.id, { density })} />
          {g.density === "full" && <p className="ks-note">{tr("الورد المليان:") + " "}{tr(COORDINATOR_NOTE)}</p>}
          <label className="ks-field ks-select">{tr("المكان على المسرح")}
            <select value={g.anchor} onChange={e => anchorEdit(api, g.id, e.target.value as AnyAnchor)}>
              {(Object.keys(L_FLOWER_ANCHOR) as FlowerGroup["anchor"][]).filter(a => a !== "arch" || d.arches.length).map(a => <option key={a} value={a}>{tr(L_FLOWER_ANCHOR[a])}</option>)}
            </select>
          </label>
          <Range label={tr("حجم المجموعة")} value={g.scale} range={LIMITS.flowerScale} step={0.05} pending={g.scale > 1} format={v => `${Math.round(v * 100)}%`} onChange={scale => setGroup(g.id, { scale }, `flowers.${g.id}.scale`)} />
        </div>
      ))}
      {d.flowers.groups.length < LIMITS.maxGroups && <Button type="button" variant="outline" className="ks-add" onClick={() => { const used = new Set(d.flowers.groups.map(g => g.anchor)); const anchor = (["front-right", "sofa-right", "front-left", "sofa-left", "back-full", "front-full"] as const).find(a => !used.has(a)) ?? "front-right"; const id = newId("flowers"); api.update(x => ({ ...x, flowers: { ...x.flowers, groups: [...x.flowers.groups, { id, type: "rose", colors: [...(x.flowers.groups[0]?.colors ?? ["blush"])], density: "mid", anchor, scale: 1 }] } })); api.select(id); }}><Plus size={16} />{" " + tr("أضيفي مجموعة ورد") + " "}<Badge /></Button>}
      <p className="ks-note">{tr("ألوان الورد وترتيبه مشمولة. نوع الورد المحدد والمجموعات الإضافية والحجم الأكبر:") + " "}{tr(COORDINATOR_NOTE)}.</p>
    </>
  );
}

function LightTab({ api }: { api: PanelApi }) {
  const d = api.design;
  return (
    <>
      <Choice title={tr("الإضاءة")} values={L_LIGHT} value={d.lighting.mode} badgeFor={k => k === "accent"} onChange={mode => api.update(x => ({ ...x, lighting: { mode } }))} />
      <p className="ks-note">{tr("الأبيض الدافئ والمحايد والمحيطية مشمولة. الإضاءة المركّزة:") + " "}{tr(COORDINATOR_NOTE)}.</p>
      <label className="ks-field">{tr("ملاحظاتك للمنسق (اختياري)")}
        <Textarea maxLength={LIMITS.notes} value={d.notes} onChange={e => api.update(x => ({ ...x, notes: e.target.value }), "notes")} placeholder={tr("مثلًا: أبي أسماءنا على لوحة المدخل، أو ورد منسدل من فوق")} />
      </label>
    </>
  );
}

export function StudioPanel({ api, tab }: { api: PanelApi; tab: StudioTab }) {
  if (tab === "stage") return <StageTab api={api} />;
  if (tab === "backdrop") return <BackdropTab api={api} />;
  if (tab === "sofa") return <SofaTab api={api} />;
  if (tab === "flowers") return <FlowersTab api={api} />;
  return <LightTab api={api} />;
}
