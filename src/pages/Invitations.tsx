import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { Navbar } from "@/components/tekillah/Navbar";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CATEGORY_LABELS, coverInk, INVITATION_TEMPLATES, type InvitationTemplate } from "@/lib/invitations/templates";
import { blankInvitation, deleteInvitation, listInvitations, listRsvps, confirmedSeats } from "@/lib/invitations/store";
import { InvitationView, templateVars } from "@/components/invitations/InvitationView";
import { Motif } from "@/components/invitations/Motif";
import "@/styles/invitations.css";

type Filter = keyof typeof CATEGORY_LABELS;

const TemplateCard = ({ t, onPreview }: { t: InvitationTemplate; onPreview: () => void }) => (
  <article className="group overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition hover:shadow-lg">
    <button type="button" onClick={onPreview} className="iv-root iv-velvet relative block aspect-[3/4] w-full" style={templateVars(t)} aria-label={`معاينة ${t.nameAr}`}>
      <div className="absolute inset-4 flex flex-col items-center justify-center rounded-2xl border text-center" style={{ borderColor: t.palette.accent }}>
        <Motif kind={t.motif} className="mb-3 h-8 w-28 iv-accent" />
        <p className="iv-display text-2xl" style={{ color: coverInk(t) }}>سعود & نورة</p>
        <p className="mt-2 text-[11px] opacity-75" style={{ color: coverInk(t) }}>الجمعة ٢٠ أغسطس</p>
      </div>
      <span className="absolute start-3 top-3 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-semibold text-foreground">قالب {String(t.number).padStart(2, "0")}</span>
      {t.saudi && <span className="absolute end-3 top-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">طابع سعودي</span>}
    </button>
    <div className="p-4">
      <h3 className="font-semibold text-foreground">{t.nameAr}</h3>
      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{t.descriptionAr}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" className="flex-1" onClick={onPreview}><Eye className="me-1 h-4 w-4" />معاينة</Button>
        <Button size="sm" className="flex-1" asChild><Link to={`/invitations/builder?template=${t.id}`}>أنشئ دعوتك</Link></Button>
      </div>
    </div>
  </article>
);

const Invitations = () => {
  const [filter, setFilter] = useState<Filter>("all");
  const [preview, setPreview] = useState<InvitationTemplate | null>(null);
  const [mine, setMine] = useState(listInvitations);
  const navigate = useNavigate();

  const shown = useMemo(() => INVITATION_TEMPLATES.filter((t) =>
    filter === "all" ? true : filter === "saudi" ? t.saudi : t.category === filter), [filter]);

  return (
    <div dir="rtl" className="min-h-screen bg-background">
      <SEO title="إنشاء دعوة — دعوات إلكترونية فاخرة | تِكله" description="أنشئ دعوة زفاف أو مناسبة إلكترونية تفاعلية مجانًا مع تأكيد الحضور وفيديو للمشاركة." />
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-28">
        <Link to="/" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowRight className="h-4 w-4" />الرئيسية</Link>
        <header className="text-center">
          <p className="text-xs font-semibold tracking-widest text-accent">تِكله · استوديو الدعوات</p>
          <h1 className="mt-3 font-display text-4xl text-foreground md:text-5xl">إنشاء دعوة</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">اختر تصميمًا، اكتب أسماءكم وتفاصيل حفلكم، وشارك رابطًا واحدًا أو فيديو مع ضيوفك — مع تأكيد الحضور والاعتذار وعدّاد المقاعد.</p>
          <p className="mt-3 inline-block rounded-full bg-secondary px-4 py-1 text-sm font-semibold text-secondary-foreground">مجانًا لجميع العملاء</p>
        </header>

        {mine.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 text-lg font-semibold text-foreground">دعواتي</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((inv) => {
                const r = listRsvps(inv.id);
                return (
                  <div key={inv.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
                    <div className="flex-1">
                      <p className="font-semibold text-foreground">{inv.names}</p>
                      <p className="text-xs text-muted-foreground">{confirmedSeats(r)} حاضر · {r.filter((x) => x.status === "declined").length} معتذر{inv.maxGuests != null ? ` · من ${inv.maxGuests}` : ""}</p>
                    </div>
                    <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => navigate(`/invitations/builder/${inv.id}`)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => { if (confirm("حذف الدعوة وردود ضيوفها؟")) { deleteInvitation(inv.id); setMine(listInvitations()); } }}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="mt-12 flex flex-wrap justify-center gap-2">
          {(Object.keys(CATEGORY_LABELS) as Filter[]).map((k) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} className="rounded-full" onClick={() => setFilter(k)}>{CATEGORY_LABELS[k]}</Button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((t) => <TemplateCard key={t.id} t={t} onPreview={() => setPreview(t)} />)}
        </div>

        <div className="mt-12 text-center">
          <Button size="lg" asChild><Link to="/invitations/builder"><Plus className="me-1 h-4 w-4" />ابدأ دعوة جديدة</Link></Button>
        </div>
      </main>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="h-[85svh] max-w-sm overflow-hidden p-0">
          <DialogTitle className="sr-only">معاينة القالب</DialogTitle>
          {preview && (
            <div className="relative h-full overflow-y-auto">
              <InvitationView mode="preview" inv={{ ...blankInvitation(preview.id), date: "2027-08-20", venue: "قاعة الماسة", slug: "demo" }} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Invitations;
