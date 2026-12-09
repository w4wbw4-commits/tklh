import { tr } from "@/design/studioEn";
import { useTranslation } from "react-i18next";
import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { Undo2, Redo2, RotateCcw, Download, Upload, Maximize2, ImageDown, ChevronUp, ChevronDown, AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { catalogImg } from "@/design/images";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { num } from "@/lib/tklhPackages";
import {
  historyReducer, initHistory, validateDesign, hasErrors, priceSplit, specText, designSpec, rebase, presetFor, parseDesign, findKosha, tryEdit,
  COORDINATOR_NOTE, INCLUDED_NOTE, FEASIBILITY_NOTE, type DesignV2,
} from "@/lib/decor";
import { Scene2D } from "./Scene2D";
import { StudioPanel, TABS, type StudioTab, type PanelApi } from "./StudioPanel";
import type { CameraView } from "./Scene3D";
import "@/styles/studio.css";

const Scene3D = lazy(() => import("./Scene3D"));

function webglAvailable() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
const prefersReduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const lowPowerDevice = () => typeof window !== "undefined" && (window.matchMedia?.("(max-width: 760px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4);

class ThreeBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const TAB_FOR: Record<string, StudioTab> = { stage: "stage", backdrop: "backdrop", sofa: "sofa" };
function tabForSelection(d: DesignV2, id: string): StudioTab | null {
  if (TAB_FOR[id]) return TAB_FOR[id];
  if (d.arches.some(a => a.id === id)) return "backdrop";
  if (d.props.some(p => p.id === id)) return "sofa";
  if (d.flowers.groups.some(g => g.id === id)) return "flowers";
  return null; // e.g. an object added in this same click — keep the current tab
}

function download(name: string, data: Blob) {
  const url = URL.createObjectURL(data); const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Rasterise the 2D SVG with tokens resolved to concrete colours. */
async function svgToPng(svg: SVGSVGElement): Promise<Blob | null> {
  const root = getComputedStyle(document.documentElement);
  const markup = new XMLSerializer().serializeToString(svg).replace(/var\((--[a-z0-9-]+)\)/g, (_, n) => root.getPropertyValue(n).trim() || "gray");
  const img = new Image(); const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  try {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("svg")); img.src = url; });
    const c = document.createElement("canvas"); c.width = 1200; c.height = 760; c.getContext("2d")!.drawImage(img, 0, 0, 1200, 760);
    return await new Promise(res => c.toBlob(res, "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

export interface StudioEditorProps {
  initial: DesignV2;
  variant: "dialog" | "page";
  onCancel: () => void;
  onSave: (d: DesignV2) => void;
  onRequestQuote?: (d: DesignV2) => void;
  onOpenFull?: (d: DesignV2) => void;
  onChange?: (d: DesignV2) => void;
  header?: ReactNode;
}

export function StudioEditor({ initial, variant, onCancel, onSave, onRequestQuote, onOpenFull, onChange, header }: StudioEditorProps) {
  const { i18n } = useTranslation();
  const [h, dispatch] = useReducer(historyReducer, initial, initHistory);
  const d = h.present;
  const originalBase = useRef(initial.baseKosha).current;
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<StudioTab>("stage");
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [camera, setCamera] = useState<CameraView>("angled");
  const [status, setStatus] = useState("");
  const [threeState, setThreeState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [sheetOpen, setSheetOpen] = useState(true);
  const [showPending, setShowPending] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const lowPower = useMemo(lowPowerDevice, []);
  const reduced = useMemo(prefersReduced, []);

  const issues = useMemo(() => validateDesign(d), [d]);
  const split = useMemo(() => priceSplit(d), [d]);
  const errors = issues.filter(i => i.level === "error");
  const warnIds = useMemo(() => new Set(issues.map(i => i.objectId)), [issues]);
  const base = findKosha(d.baseKosha);

  useEffect(() => { onChange?.(d); }, [d, onChange]);
  useEffect(() => { if (!status) return; const t = setTimeout(() => setStatus(""), 3800); return () => clearTimeout(t); }, [status]);

  const select = useCallback((id: string | null) => { setSelected(id); const t = id ? tabForSelection(d, id) : null; if (t) setTab(t); }, [d]);
  const api: PanelApi = {
    design: d, originalBase, selected,
    update: (fn, coalesce) => dispatch({ type: "apply", update: fn, coalesce }),
    rebaseTo: id => { dispatch({ type: "apply", update: x => rebase(x, id) }); setStatus(tr(`الأساس صار كوشة ${findKosha(id)?.code ?? ""}`)); },
    select, notify: setStatus,
  };
  const commit = (next: DesignV2, id: string) => {
    const r = tryEdit(d, next, id);
    if (r.ok) dispatch({ type: "apply", update: () => r.design }); else setStatus(tr(r.message));
  };

  const switchView = (v: "2d" | "3d") => {
    if (v === "3d") {
      if (!webglAvailable()) { setThreeState("failed"); setStatus(tr("جهازك ما يدعم العرض ثلاثي الأبعاد، نكمل بالرسم التوضيحي")); return; }
      if (threeState !== "ready") setThreeState("loading");
    }
    setView(v);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement; if (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT") return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); dispatch({ type: e.shiftKey ? "redo" : "undo" }); }
    else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); dispatch({ type: "redo" }); }
  };
  const save = (after?: (x: DesignV2) => void) => {
    if (hasErrors(issues)) { setStatus(tr(`صلّحي قبل الحفظ: ${errors[0].message}`)); return; }
    onSave(d); after?.(d);
  };
  const exportImage = async () => {
    let blob: Blob | null = null;
    if (view === "3d" && canvasRef.current) blob = await new Promise(res => canvasRef.current!.toBlob(res, "image/png"));
    else if (svgRef.current) blob = await svgToPng(svgRef.current);
    if (blob) download(`tklh-kosha-${d.id}.png`, blob); else setStatus(tr("تعذّر تجهيز الصورة على هذا المتصفح"));
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try { const raw = JSON.parse(await f.text()); const parsed = parseDesign(raw?.design ?? raw); if (!parsed) throw new Error("invalid"); dispatch({ type: "load", design: parsed }); setStatus(tr("حمّلنا التصميم")); }
    catch { setStatus(tr("الملف مو تصميم تكله صالح")); }
    if (fileRef.current) fileRef.current.value = "";
  };

  const label3d = threeState === "failed" ? null : view === "3d";
  const studioTabs = tabRow({ ids: TABS.map(t => t.id), value: tab, onChange: (id: StudioTab) => { setTab(id); setSheetOpen(true); }, prefix: "ks-tab", label: tr("أقسام التصميم"), panelId: "ks-tabpanel" });
  return (
    <div className={`pkg-scope kstudio kstudio-${variant}`} dir={i18n.language?.startsWith("ar") ? "rtl" : "ltr"} onKeyDown={onKey}>
      {header}
      <div className="ks-body">
        <section className="ks-preview" aria-label={tr("المعاينة")}>
          <div className="ks-toolbar" role="toolbar" aria-label={tr("أدوات العرض والتاريخ")}>
            <div className="ks-seg" role="radiogroup" aria-label={tr("طريقة العرض")}>
              <Button type="button" size="sm" variant={view === "2d" ? "default" : "ghost"} role="radio" aria-checked={view === "2d"} onClick={() => switchView("2d")}>2D</Button>
              <Button type="button" size="sm" variant={view === "3d" ? "default" : "ghost"} role="radio" aria-checked={view === "3d"} onClick={() => switchView("3d")}>3D</Button>
            </div>
            {view === "3d" && <div className="ks-seg" role="radiogroup" aria-label={tr("زاوية الكاميرا")}>
              {(["front", "angled", "top"] as const).map(v => <Button key={v} type="button" size="sm" variant={camera === v ? "default" : "ghost"} role="radio" aria-checked={camera === v} onClick={() => setCamera(v)}>{{ front: tr("أمامي"), angled: tr("مائل"), top: tr("علوي") }[v]}</Button>)}
            </div>}
            <div className="ks-tools">
              <Button type="button" size="icon" variant="ghost" aria-label={tr("تراجع")} title={tr("تراجع (Ctrl+Z)")} disabled={!h.past.length} onClick={() => dispatch({ type: "undo" })}><Undo2 /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={tr("إعادة")} title={tr("إعادة (Ctrl+Shift+Z)")} disabled={!h.future.length} onClick={() => dispatch({ type: "redo" })}><Redo2 /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={tr("رجوع للأساس")} title={tr("رجوع لتنسيق الأساس")} onClick={() => { dispatch({ type: "reset", design: presetFor(d.baseKosha, d.id) }); setSelected(null); setStatus(tr("رجعنا لتنسيق الأساس")); }}><RotateCcw /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={tr("تنزيل صورة المعاينة")} title={tr("تنزيل صورة")} onClick={exportImage}><ImageDown /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={tr("تنزيل المواصفات")} title={tr("تنزيل المواصفات (نص + JSON)")} onClick={() => { download(`tklh-kosha-${d.id}.txt`, new Blob([specText(d)], { type: "text/plain;charset=utf-8" })); download(`tklh-kosha-${d.id}.json`, new Blob([JSON.stringify({ design: d, spec: designSpec(d) }, null, 2)], { type: "application/json" })); }}><Download /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={tr("تحميل تصميم محفوظ")} title={tr("تحميل تصميم (JSON)")} onClick={() => fileRef.current?.click()}><Upload /></Button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => importFile(e.target.files?.[0])} />
              {onOpenFull && <Button type="button" size="icon" variant="ghost" aria-label={tr("فتح الاستوديو بملء الشاشة")} title={tr("ملء الشاشة")} onClick={() => onOpenFull(d)}><Maximize2 /></Button>}
            </div>
          </div>
          <div className="ks-stage" data-scene-ready={view === "2d" || threeState === "ready" ? "" : undefined}>
            {view === "3d" && threeState !== "failed" ? (
              <ThreeBoundary onError={() => { setThreeState("failed"); setView("2d"); setStatus(tr("تعذّر تشغيل العرض ثلاثي الأبعاد، نكمل بالرسم التوضيحي")); }}>
                <Suspense fallback={<div className="ks-loading">{tr("نجهّز المعاينة ثلاثية الأبعاد…")}</div>}>
                  <Scene3D design={d} selected={selected} onSelect={select} camera={camera} lowPower={lowPower} reducedMotion={reduced} onCanvas={c => { canvasRef.current = c; }} onReady={() => setThreeState("ready")} />
                </Suspense>
              </ThreeBoundary>
            ) : (
              <Scene2D ref={svgRef} design={d} interactive selected={selected} onSelect={select} onCommit={commit} warnIds={warnIds} className="ks-svg" />
            )}
            <span className="ks-label">{label3d ? tr("معاينة ثلاثية الأبعاد تقريبية · الصورة الحقيقية هي المرجع") : tr("رسم توضيحي")}</span>
            {selected && <span className="ks-selected">{tr("محدد:") + " "}{selected === "stage" ? tr("المسرح") : selected === "backdrop" ? tr("الخلفية") : selected === "sofa" ? tr("الكنب") : tr(TABS.find(t => t.id === (tabForSelection(d, selected) ?? tab))?.label ?? "")}<Button type="button" size="icon" variant="ghost" aria-label={tr("إلغاء التحديد")} onClick={() => setSelected(null)}><X size={14} /></Button></span>}
          </div>
          <p className="ks-help">{view === "2d" ? tr("اضغطي على أي قطعة لتعديلها، واسحبيها لمكان ثاني. بالكيبورد: Tab للتنقل، الأسهم للتحريك، وShift مع الأسهم للمقاس.") : tr("اسحبي لتدوير الكاميرا، وكبّري بالعجلة أو بإصبعين. اضغطي على أي قطعة لتعديلها.")}</p>
          {issues.length > 0 && <ul className="ks-issues" aria-live="polite">{issues.slice(0, 5).map((i, k) => <li key={k} className={i.level}><AlertTriangle size={14} />{tr(i.message)}<Button type="button" variant="link" size="sm" onClick={() => select(i.objectId)}>{tr("حدديها")}</Button></li>)}</ul>}
          {base && <div className="ks-base-strip"><img {...catalogImg(base.img, "thumb")} alt={tr(base.desc, "Kosha design")} /><div><strong>{tr("الأساس: كوشة") + " "}{base.code}</strong><p>{tr(base.desc, "")}</p><small>{tr("الصورة الحقيقية هي مرجع التنفيذ. الرسم والمعاينة للتوضيح فقط.")}</small></div></div>}
        </section>
        <section className={`ks-panel ${sheetOpen ? "open" : ""}`} aria-label={tr("خيارات التصميم")}>
          <Button type="button" variant="ghost" className="ks-sheet-handle" aria-expanded={sheetOpen} onClick={() => setSheetOpen(o => !o)}>{sheetOpen ? <ChevronDown /> : <ChevronUp />}<span>{tr("الخيارات")}</span></Button>
          <div className="ks-tabs" {...studioTabs.list}>
            {TABS.map(t => <Button key={t.id} type="button" {...studioTabs.tab(t.id)} variant="ghost" className={tab === t.id ? "active" : ""} onClick={() => { setTab(t.id); setSheetOpen(true); }}>{tr(t.label)}</Button>)}
          </div>
          <div className="ks-panel-scroll" role="tabpanel" id="ks-tabpanel" aria-labelledby={`ks-tab-${tab}`}><StudioPanel api={api} tab={tab} /></div>
        </section>
      </div>
      <div className="ks-footer">
        <div className="ks-price">
          <div><span>{tr("السعر الأساسي المعروف")}</span><strong>{split.knownBasePrice != null ? tr(`${num(split.knownBasePrice)} ر.س`) : tr("يحدده المنسق")}</strong>{split.baseCode && <small>{tr("كوشة") + " "}{split.baseCode}</small>}</div>
          <p>{tr(INCLUDED_NOTE)}</p>
          {split.pending.length > 0 && <div className="ks-pending">
            <Button type="button" variant="link" aria-expanded={showPending} onClick={() => setShowPending(s => !s)}>{tr("طلبات تخصيص بانتظار التسعير (")}{split.pending.length})</Button>
            <p className="ks-pending-note">{tr(COORDINATOR_NOTE)}</p>
            {showPending && <ul>{split.pending.map(p => <li key={p.key}>{tr(p.label)} · <em>{tr(COORDINATOR_NOTE)}</em></li>)}</ul>}
          </div>}
          <small className="ks-feasible">{tr(FEASIBILITY_NOTE)}</small>
        </div>
        <div className="ks-actions">
          <Button type="button" variant="ghost" onClick={onCancel}>{tr("إلغاء")}</Button>
          <Button type="button" variant="outline" disabled={!!errors.length} onClick={() => save()}>{tr("احفظي تصوري")}</Button>
          {onRequestQuote && <Button type="button" disabled={!!errors.length} onClick={() => save(onRequestQuote)}>{tr("طلب عرض سعر")}</Button>}
        </div>
        <p className="ks-status" role="status" aria-live="polite">{status}</p>
      </div>
    </div>
  );
}
