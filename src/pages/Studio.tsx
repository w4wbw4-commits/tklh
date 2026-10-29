import { useCallback, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { usePackage } from "@/components/tekillah/packages/PackageContext";
import { StudioEditor } from "@/components/tekillah/decor/studio/StudioEditor";
import { initialDesign, saveDesign, readDraft, writeDraft, clearDraft, safeReturn } from "@/components/tekillah/decor/studio/studioState";
import type { DesignV2 } from "@/lib/decor";
import "@/styles/packages.css";
import "@/styles/decor.css";

/** Full-screen kosha studio. Shares the package state with the planner and package pages. */
export default function Studio() {
  const { state, setState, tier } = usePackage();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const back = safeReturn(params.get("from"));
  // A draft handed over from the pop-up studio (or kept across a refresh) wins over the saved design.
  const initial = useMemo(() => readDraft() ?? initialDesign(state.selections), []); // eslint-disable-line react-hooks/exhaustive-deps
  const onChange = useCallback((d: DesignV2) => writeDraft(d), []);
  const leave = () => { clearDraft(); navigate(back); };
  return (
    <main className="pkg-scope" dir="rtl">
      <SEO title="استوديو تصميم الكوشة — تكله" description="صممي كوشتك بالألوان والورد والكنب والإضاءة، وشوفي التصور مباشرة بالرسم والمعاينة ثلاثية الأبعاد." canonical="https://tklh.sa/studio" noindex />
      <StudioEditor
        variant="page"
        initial={initial}
        onChange={onChange}
        onCancel={leave}
        onSave={d => { setState(p => saveDesign(p, d)); clearDraft(); navigate(back); }}
        onRequestQuote={() => { clearDraft(); navigate(`/package/${tier}?request=1`); }}
        header={
          <header className="ks-page-head">
            <div><h1>شكّلي تنسيقك</h1><p>أنتِ تختارين الألوان والترتيب، وحنا ننفذه بنفس جودة الصورة الحقيقية.</p></div>
            <Button asChild variant="ghost"><Link to={back} onClick={() => clearDraft()}><ArrowRight /> رجوع</Link></Button>
          </header>
        }
      />
    </main>
  );
}
