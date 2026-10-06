import { useState } from "react";
import { Phone, Palette, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePackage } from "@/components/tekillah/packages/PackageContext";
import { defaultStudio, studioText } from "@/lib/decorStudio";
import { DecorStudio } from "./DecorStudio";
import { DecorCallDialog } from "./DecorCallDialog";
import { DecorVisual, DecorColors } from "./DecorVisual";
import "@/styles/packages.css";
import "@/styles/decor.css";
export function DecorSummary() {
 const { state } = usePackage(); const { studio, decorCall } = state.selections;
 if (!studio && !decorCall) return null;
 return <div className="decor-mini-summary">{studio && <><DecorColors studio={studio} /><p>تصوّرك للتنسيق محفوظ</p>{studio.density === "full" && <small>الورد المليان يأكد سعره المنسق</small>}</>}{decorCall && <p>مكالمة مع منسق: {decorCall.slot}</p>}</div>;
}
export function DecorChoice() {
 const { state, setState } = usePackage(); const [dialog, setDialog] = useState<"call" | "studio" | null>(null); const [notice, setNotice] = useState("");
 const { studio, decorCall, decorMode } = state.selections;
 return <section className="pkg-scope decor-choice" dir="rtl"><span className="pkg-kicker">التنسيق</span><h2>ليلتك.. على ذوقك أنتِ</h2><p>حنا نبني ليلتك بالطريقة اللي تحبينها. كلّمي أحد منسقينا ويبني معك التصور من أول فكرة، أو اختاري أي تنسيق يعجبك وشكّليه على كيفك: الألوان، الترتيب، وتشوفين تصورك قبل لا تثبّتين.</p><div className="decor-choice-grid"><Button variant="ghost" className={`decor-choice-option ${decorMode === "call" ? "selected" : ""}`} onClick={() => setDialog("call")}><Phone /><strong>كلّمي منسقنا</strong><span>يتصل عليك في الوقت اللي يناسبك، يسمع تصورك ويبنيه معك من الصفر.</span>{decorCall && <small>مكالمتك {decorCall.slot} <Check size={14} /></small>}</Button><Button variant="ghost" className={`decor-choice-option ${decorMode === "studio" ? "selected" : ""}`} onClick={() => setDialog("studio")}><Palette /><strong>اختاري وشكّلي</strong><span>اختاري أي تنسيق من مزودينا، وغيّري ألوان الورد والكنب والخلفية وترتيبها كيف ما تبين.</span><small>الألوان · الترتيب · التصوّر</small></Button></div>{studio && <div className="decor-saved"><DecorVisual studio={studio} /><div><strong>تصوّرك محفوظ</strong><DecorColors studio={studio} /><p>{studioText(studio)}</p><Button variant="link" onClick={() => setDialog("studio")}>عدّلي تصوّرك</Button></div></div>}<p className="decor-caption">تغيير الألوان والترتيب مشمول بالسعر. أي إضافة على التنسيق يأكد سعرها المنسق قبل التثبيت.</p>{notice && <p className="decor-notice" role="status">{notice}</p>}{dialog === "studio" && <DecorStudio initial={studio ? { ...studio, base: state.selections.kosha ?? studio.base } : defaultStudio(state.selections.kosha ?? "K-H20")} onClose={() => setDialog(null)} onSave={s => { setState(p => ({ ...p, services: p.services.includes("decor") ? p.services : [...p.services,"decor"], selections: { ...p.selections, kosha: s.base, studio: s, decorMode: "studio" }, modified: true })); setDialog(null); setNotice("حفظنا تصوّرك"); }} />}{dialog === "call" && <DecorCallDialog onClose={() => setDialog(null)} onSaved={c => { setState(p => ({ ...p, selections: { ...p.selections, decorCall: c, decorMode: "call" } })); setDialog(null); setNotice(`تم، منسقنا بيتصل عليك ${c.slot}`); }} />}</section>;
}
