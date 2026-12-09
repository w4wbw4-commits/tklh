import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { Navbar } from "@/components/tekillah/Navbar";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CATEGORY_LABELS, coverInk, INVITATION_TEMPLATES, type InvitationTemplate } from "@/lib/invitations/templates";
import { blankInvitation, deleteInvitation, listInvitations, listRsvps, confirmedSeats } from "@/lib/invitations/store";
import { demoFrameData, displayNames, isReferenceTemplate, referenceOf } from "@/lib/invitations/reference";
import { InvitationView, templateVars } from "@/components/invitations/InvitationView";
import { ReferenceFrame } from "@/components/invitations/ReferenceFrame";
import { Motif } from "@/components/invitations/Motif";
import "@/styles/invitations.css";
import { useTranslation } from "react-i18next";
import { L } from "@/i18n/bilingual";

const CATEGORY_EN: Record<string, string> = { all: "All", saudi: "Saudi style", wedding: "Weddings", men: "Men", women: "Women", celebration: "Celebrations" };
const isArabic = () => L("ar", "en") === "ar";
const tName = (t: InvitationTemplate) => (isArabic() ? t.nameAr : t.nameEn);

type Filter = keyof typeof CATEGORY_LABELS;

/** Moving cover of an imported design: plays only while on screen. */
const DesignFilm = ({ t }: { t: InvitationTemplate }) => {
  const meta = referenceOf(t.id)!;
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.play().catch(() => undefined); } else v.pause();
    }, { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video ref={ref} className="absolute inset-0 h-full w-full object-cover" poster={meta.poster} src={meta.video}
      muted loop playsInline preload="none" disablePictureInPicture aria-hidden="true" />
  );
};

const TemplateCard = ({ t, onPreview }: { t: InvitationTemplate; onPreview: () => void }) => {
  const imported = isReferenceTemplate(t.id);
  return (
    <article className="group overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition hover:shadow-lg">
      {imported ? (
        <button type="button" onClick={onPreview} className="relative block aspect-[9/16] w-full overflow-hidden bg-muted" aria-label={`${L("معاينة","Preview")} ${tName(t)}`}>
          <DesignFilm t={t} />
          <span className="absolute bottom-3 start-3 inline-flex items-center gap-1 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-semibold text-foreground"><Play className="h-3 w-3" />{L("متحركة","Animated")}</span>
          <span className="absolute start-3 top-3 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-semibold text-foreground">{L("قالب","Design")} {String(t.number).padStart(2, "0")}</span>
        </button>
      ) : (
        <button type="button" onClick={onPreview} className="iv-root iv-velvet relative block aspect-[9/16] w-full" style={templateVars(t)} aria-label={`${L("معاينة","Preview")} ${tName(t)}`}>
          <div className="absolute inset-4 flex flex-col items-center justify-center rounded-2xl border text-center" style={{ borderColor: t.palette.accent }}>
            <Motif kind={t.motif} className="mb-3 h-8 w-28 iv-accent" />
            <p className="iv-display text-2xl" style={{ color: coverInk(t) }}>{L("سعود & نورة","Saud & Noura")}</p>
            <p className="mt-2 text-[11px] opacity-75" style={{ color: coverInk(t) }}>{L("الجمعة 20 أغسطس","Friday 20 August")}</p>
          </div>
          <span className="absolute start-3 top-3 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-semibold text-foreground">{L("قالب","Design")} {String(t.number).padStart(2, "0")}</span>
          <span className="absolute end-3 top-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">{L("طابع سعودي","Saudi style")}</span>
        </button>
      )}
      <div className="p-4">
        <h3 className="font-semibold text-foreground">{tName(t)}</h3>
        {isArabic() && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{t.descriptionAr}</p>}
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={onPreview}><Eye className="me-1 h-4 w-4" />{L("معاينة","Preview")}</Button>
          <Button size="sm" className="flex-1" asChild><Link to={`/invitations/builder?template=${t.id}`}>{L("أنشئ دعوتك","Create yours")}</Link></Button>
        </div>
      </div>
    </article>
  );
};

const Invitations = () => {
  useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [preview, setPreview] = useState<InvitationTemplate | null>(null);
  const [mine, setMine] = useState(listInvitations);
  const navigate = useNavigate();

  const shown = useMemo(() => INVITATION_TEMPLATES.filter((t) =>
    filter === "all" ? true : filter === "saudi" ? t.saudi : t.category === filter), [filter]);

  return (
    <div dir={isArabic() ? "rtl" : "ltr"} className="min-h-screen bg-background">
      <SEO title={L("إنشاء دعوة · دعوات إلكترونية فاخرة","Create an invitation · luxury e-invitations")} description={L("أنشئ دعوة زفاف أو مناسبة إلكترونية تفاعلية مجانًا مع تأكيد الحضور وفيديو للمشاركة.","Create a free interactive wedding or event e-invitation with RSVP and a shareable video.")} />
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-28">
        <Link to="/" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowRight className="h-4 w-4 ltr:rotate-180" />{L("الرئيسية","Home")}</Link>
        <header className="text-center">
          <p className="text-xs font-semibold tracking-widest text-accent">{L("تِكله · استوديو الدعوات","TKLH · Invitation studio")}</p>
          <h1 className="mt-3 font-display text-4xl text-foreground md:text-5xl">{L("إنشاء دعوة","Create an invitation")}</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{L("اختر تصميمًا، اكتب أسماءكم وتفاصيل حفلكم، وشارك رابطًا واحدًا أو فيديو مع ضيوفك، مع تأكيد الحضور والاعتذار وعدّاد المقاعد.","Pick a design, add your names and event details, and share one link or a video with your guests, with accept/decline replies and a seat counter. Every design comes in Arabic and English.")}</p>
          <p className="mt-3 inline-block rounded-full bg-secondary px-4 py-1 text-sm font-semibold text-secondary-foreground">{L("مجانًا لجميع العملاء","Free for all customers")}</p>
        </header>

        {mine.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 text-lg font-semibold text-foreground">{L("دعواتي","My invitations")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((inv) => {
                const r = listRsvps(inv.id);
                return (
                  <div key={inv.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
                    <div className="flex-1">
                      <p className="font-semibold text-foreground">{isReferenceTemplate(inv.templateId) ? displayNames(inv) : inv.names}</p>
                      <p className="text-xs text-muted-foreground">{confirmedSeats(r)} {L("حاضر","attending")} · {r.filter((x) => x.status === "declined").length} {L("معتذر","declined")}{inv.maxGuests != null ? ` · ${L("من","of")} ${inv.maxGuests}` : ""}</p>
                    </div>
                    <Button size="icon" variant="ghost" aria-label={L("تعديل","Edit")} onClick={() => navigate(`/invitations/builder/${inv.id}`)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label={L("حذف","Delete")} onClick={() => { if (confirm(L("حذف الدعوة وردود ضيوفها؟","Delete this invitation and its replies?"))) { deleteInvitation(inv.id); setMine(listInvitations()); } }}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="mt-12 flex flex-wrap justify-center gap-2">
          {(Object.keys(CATEGORY_LABELS) as Filter[]).map((k) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} className="rounded-full" onClick={() => setFilter(k)}>{isArabic() ? CATEGORY_LABELS[k] : CATEGORY_EN[k]}</Button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((t) => <TemplateCard key={t.id} t={t} onPreview={() => setPreview(t)} />)}
        </div>

        <div className="mt-12 text-center">
          <Button size="lg" asChild><Link to="/invitations/builder"><Plus className="me-1 h-4 w-4" />{L("ابدأ دعوة جديدة","Start a new invitation")}</Link></Button>
        </div>
      </main>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="h-[88svh] max-w-sm overflow-hidden p-0">
          <DialogTitle className="sr-only">{L("معاينة القالب","Design preview")}</DialogTitle>
          {preview && (isReferenceTemplate(preview.id) ? (
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1"><ReferenceFrame templateId={preview.id} data={demoFrameData()} title={`${L("معاينة","Preview")} ${tName(preview)}`} /></div>
              <div className="flex items-center gap-2 border-t border-border bg-background p-3">
                <p className="flex-1 truncate text-sm font-semibold text-foreground">{tName(preview)}</p>
                <Button size="sm" asChild><Link to={`/invitations/builder?template=${preview.id}`}>{L("أنشئ دعوتك","Create yours")}</Link></Button>
              </div>
            </div>
          ) : (
            <div className="relative h-full overflow-y-auto">
              <InvitationView mode="preview" inv={{ ...blankInvitation(preview.id), date: "2027-08-20", venue: "قاعة الماسة", slug: "demo" }} />
            </div>
          ))}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Invitations;
