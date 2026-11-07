import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, Copy, Download, Film, Plus, RotateCcw, Save, Share2, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InvitationView, templateVars } from "@/components/invitations/InvitationView";
import { Motif } from "@/components/invitations/Motif";
import { INVITATION_TEMPLATES } from "@/lib/invitations/templates";
import { blankInvitation, confirmedSeats, exportRsvpsCsv, getInvitation, listRsvps, saveInvitation, type InvitationData } from "@/lib/invitations/store";
import { inviteLink, whatsappLink } from "@/lib/invitations/share";
import { recordInvitationVideo, supportsVideoExport } from "@/lib/invitations/video";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>
);

const InvitationBuilder = () => {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [inv, setInv] = useState<InvitationData>(() => (id && getInvitation(id)) || blankInvitation(params.get("template") || INVITATION_TEMPLATES[0].id));
  const [replay, setReplay] = useState(0);
  const [guestName, setGuestName] = useState("");
  const [guestSeats, setGuestSeats] = useState(2);
  const [video, setVideo] = useState<number | null>(null);
  const saved = !!inv.slug;
  const rsvps = useMemo(() => (saved ? listRsvps(inv.id) : []), [inv.id, saved, inv.updatedAt]);

  const set = <K extends keyof InvitationData>(k: K, v: InvitationData[K]) => setInv((p) => ({ ...p, [k]: v }));

  // autosave edits of an already-saved invitation on this device
  useEffect(() => {
    if (!saved) return;
    const h = setTimeout(() => saveInvitation(inv), 800);
    return () => clearTimeout(h);
  }, [inv, saved]);

  const save = () => {
    if (!inv.names.trim()) return toast.error("اكتب الأسماء أولًا");
    if (!inv.date) return toast.error("حدد تاريخ الحفل");
    const next = saveInvitation(inv);
    setInv(next);
    if (!id) navigate(`/invitations/builder/${next.id}`, { replace: true });
    toast.success("حُفظت الدعوة");
  };

  const copy = async (text: string) => { await navigator.clipboard.writeText(text); toast.success("نُسخ الرابط"); };

  const makeVideo = async () => {
    if (!supportsVideoExport()) return toast.error("متصفحك لا يدعم إنشاء الفيديو — جرّب Chrome أو Safari الحديث");
    setVideo(0);
    try {
      const { blob, ext } = await recordInvitationVideo(inv, setVideo);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `دعوة-${inv.slug || "tklh"}.${ext}`; a.click();
      toast.success("جُهّز الفيديو");
    } catch { toast.error("تعذر إنشاء الفيديو"); }
    setVideo(null);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-background/90 px-4 py-3 backdrop-blur">
        <Link to="/invitations" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowRight className="h-4 w-4" />القوالب</Link>
        <h1 className="flex-1 text-center font-semibold text-foreground">إنشاء دعوة</h1>
        <Button size="sm" onClick={save}><Save className="me-1 h-4 w-4" />{saved ? "حفظ" : "حفظ الدعوة"}</Button>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-[1fr_400px]">
        <Tabs defaultValue="design" className="min-w-0">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="design">القالب</TabsTrigger>
            <TabsTrigger value="basics">البيانات</TabsTrigger>
            <TabsTrigger value="sections">الأقسام</TabsTrigger>
            <TabsTrigger value="rsvp">الحضور</TabsTrigger>
            <TabsTrigger value="share">المشاركة</TabsTrigger>
          </TabsList>

          <TabsContent value="design" className="mt-4">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {INVITATION_TEMPLATES.map((t) => (
                <button key={t.id} type="button" onClick={() => { set("templateId", t.id); setReplay((r) => r + 1); }}
                  className={`overflow-hidden rounded-2xl border-2 text-start transition ${inv.templateId === t.id ? "border-primary" : "border-transparent"}`}>
                  <div className="iv-root iv-velvet grid aspect-[3/4] place-items-center" style={templateVars(t)}>
                    <Motif kind={t.motif} className="h-6 w-20 iv-accent" />
                  </div>
                  <p className="truncate bg-card px-2 py-1.5 text-[11px] font-medium text-foreground">{t.nameAr}</p>
                </button>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="basics" className="mt-4 space-y-4">
            <Field label="الداعون"><Input value={inv.hosts} maxLength={120} onChange={(e) => set("hosts", e.target.value)} /></Field>
            <Field label="عبارة الدعوة"><Input value={inv.headline} maxLength={120} onChange={(e) => set("headline", e.target.value)} /></Field>
            <Field label="الأسماء"><Input value={inv.names} maxLength={60} onChange={(e) => set("names", e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="التاريخ"><Input type="date" value={inv.date} onChange={(e) => set("date", e.target.value)} /></Field>
              <Field label="الوقت"><Input type="time" value={inv.time} onChange={(e) => set("time", e.target.value)} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="القاعة"><Input value={inv.venue} maxLength={80} onChange={(e) => set("venue", e.target.value)} /></Field>
              <Field label="المدينة"><Input value={inv.city} maxLength={40} onChange={(e) => set("city", e.target.value)} /></Field>
            </div>
            <Field label="رابط الموقع في الخرائط (اختياري)"><Input dir="ltr" value={inv.mapUrl} maxLength={300} placeholder="https://maps.google.com/..." onChange={(e) => set("mapUrl", e.target.value)} /></Field>
            <Field label="القسم">
              <div className="flex flex-wrap gap-2">
                {([["none", "بدون"], ["men", "قسم الرجال"], ["women", "قسم النساء"], ["both", "القسمان"]] as const).map(([v, l]) => (
                  <Button key={v} type="button" size="sm" variant={inv.section === v ? "default" : "outline"} onClick={() => set("section", v)}>{l}</Button>
                ))}
              </div>
            </Field>
          </TabsContent>

          <TabsContent value="sections" className="mt-4 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label>رسالة لكم</Label><Switch checked={inv.showLetter} onCheckedChange={(v) => set("showLetter", v)} /></div>
              {inv.showLetter && <Textarea rows={3} maxLength={600} value={inv.letter} onChange={(e) => set("letter", e.target.value)} />}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label>برنامج الحفل (حتى 6 فقرات)</Label><Switch checked={inv.showTimeline} onCheckedChange={(v) => set("showTimeline", v)} /></div>
              {inv.showTimeline && (
                <>
                  {inv.timeline.map((x, i) => (
                    <div key={i} className="flex gap-2">
                      <Input type="time" className="w-32" value={x.time} onChange={(e) => set("timeline", inv.timeline.map((y, j) => (j === i ? { ...y, time: e.target.value } : y)))} />
                      <Input value={x.title} maxLength={60} onChange={(e) => set("timeline", inv.timeline.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)))} />
                      <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => set("timeline", inv.timeline.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  {inv.timeline.length < 6 && <Button size="sm" variant="outline" onClick={() => set("timeline", [...inv.timeline, { time: "22:00", title: "" }])}><Plus className="me-1 h-4 w-4" />فقرة</Button>}
                </>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label>قواعد اللباس</Label><Switch checked={inv.showDress} onCheckedChange={(v) => set("showDress", v)} /></div>
              {inv.showDress && (
                <>
                  <div className="flex gap-2">
                    {inv.dressColors.map((c, i) => <input key={i} type="color" aria-label={`لون ${i + 1}`} value={c} className="h-10 w-10 cursor-pointer rounded-full border border-border" onChange={(e) => set("dressColors", inv.dressColors.map((y, j) => (j === i ? e.target.value : y)))} />)}
                    {inv.dressColors.length < 5 && <Button size="icon" variant="outline" aria-label="إضافة لون" onClick={() => set("dressColors", [...inv.dressColors, "#ffffff"])}><Plus className="h-4 w-4" /></Button>}
                    {inv.dressColors.length > 1 && <Button size="icon" variant="ghost" aria-label="حذف لون" onClick={() => set("dressColors", inv.dressColors.slice(0, -1))}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                  <Input value={inv.dressNote} maxLength={120} onChange={(e) => set("dressNote", e.target.value)} />
                </>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label>ملاحظات الحفل</Label><Switch checked={inv.showNotes} onCheckedChange={(v) => set("showNotes", v)} /></div>
              {inv.showNotes && (
                <>
                  {inv.notes.map((n, i) => (
                    <div key={i} className="flex gap-2">
                      <Input value={n} maxLength={120} onChange={(e) => set("notes", inv.notes.map((y, j) => (j === i ? e.target.value : y)))} />
                      <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => set("notes", inv.notes.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  {inv.notes.length < 6 && <Button size="sm" variant="outline" onClick={() => set("notes", [...inv.notes, ""])}><Plus className="me-1 h-4 w-4" />ملاحظة</Button>}
                </>
              )}
            </div>
            <Field label="موسيقى خلفية — رابط ملف صوتي (اختياري)"><Input dir="ltr" value={inv.musicUrl} maxLength={300} placeholder="https://.../music.mp3" onChange={(e) => set("musicUrl", e.target.value)} /></Field>
          </TabsContent>

          <TabsContent value="rsvp" className="mt-4 space-y-4">
            <div className="flex items-center justify-between"><Label>تفعيل تأكيد الحضور والاعتذار</Label><Switch checked={inv.rsvpEnabled} onCheckedChange={(v) => set("rsvpEnabled", v)} /></div>
            {inv.rsvpEnabled && (
              <>
                <div className="flex items-center justify-between"><Label>تحديد عدد أقصى للحضور</Label><Switch checked={inv.maxGuests != null} onCheckedChange={(v) => set("maxGuests", v ? 200 : null)} /></div>
                {inv.maxGuests != null && <Field label="الحد الأقصى للمقاعد"><Input type="number" min={1} max={5000} value={inv.maxGuests} onChange={(e) => set("maxGuests", Math.max(1, Math.min(5000, Number(e.target.value) || 1)))} /></Field>}
                <Field label="رسالة اكتمال العدد"><Input value={inv.fullMessage} maxLength={140} onChange={(e) => set("fullMessage", e.target.value)} /></Field>
              </>
            )}
            {saved && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="flex items-center gap-2 font-semibold text-foreground"><Users className="h-4 w-4" />كشف الضيوف</p>
                  <Button size="sm" variant="outline" disabled={!rsvps.length} onClick={() => exportRsvpsCsv(inv, rsvps)}><Download className="me-1 h-4 w-4" />تصدير Excel</Button>
                </div>
                <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-secondary p-2"><p className="text-xl font-bold text-foreground">{confirmedSeats(rsvps)}</p><p className="text-[11px] text-muted-foreground">مقعد مؤكد</p></div>
                  <div className="rounded-xl bg-secondary p-2"><p className="text-xl font-bold text-foreground">{rsvps.filter((r) => r.status === "declined").length}</p><p className="text-[11px] text-muted-foreground">معتذر</p></div>
                  <div className="rounded-xl bg-secondary p-2"><p className="text-xl font-bold text-foreground">{inv.maxGuests != null ? Math.max(0, inv.maxGuests - confirmedSeats(rsvps)) : "∞"}</p><p className="text-[11px] text-muted-foreground">متبقٍ</p></div>
                </div>
                {rsvps.length === 0 ? <p className="text-sm text-muted-foreground">لا توجد ردود بعد.</p> : (
                  <ul className="max-h-60 divide-y divide-border overflow-y-auto text-sm">
                    {rsvps.map((r) => <li key={r.id} className="flex justify-between py-2"><span className="text-foreground">{r.guestName}</span><span className="text-muted-foreground">{r.status === "confirmed" ? `حاضر · ${r.seats}` : "معتذر"}</span></li>)}
                  </ul>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="share" className="mt-4 space-y-5">
            {!saved ? <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">احفظ الدعوة أولًا للحصول على الرابط والفيديو.</p> : (
              <>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">الرابط العام</p>
                  <div className="flex gap-2">
                    <Button className="flex-1" variant="outline" onClick={() => copy(inviteLink(inv))}><Copy className="me-1 h-4 w-4" />نسخ الرابط</Button>
                    <Button className="flex-1" asChild><a href={whatsappLink(inv)} target="_blank" rel="noreferrer"><Share2 className="me-1 h-4 w-4" />واتساب</a></Button>
                  </div>
                  <Button variant="link" className="px-0" asChild><a href={inviteLink(inv)} target="_blank" rel="noreferrer">افتح الدعوة كضيف</a></Button>
                </div>
                <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">دعوة باسم الضيف</p>
                  <p className="text-xs text-muted-foreground">تظهر الدعوة باسم الضيف ويُحدد له عدد المقاعد.</p>
                  <div className="flex gap-2">
                    <Input placeholder="مثال: أبو سلطان" value={guestName} maxLength={60} onChange={(e) => setGuestName(e.target.value)} />
                    <Input type="number" min={1} max={20} className="w-20" value={guestSeats} onChange={(e) => setGuestSeats(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} aria-label="عدد المقاعد" />
                  </div>
                  <div className="flex gap-2">
                    <Button className="flex-1" variant="outline" disabled={!guestName.trim()} onClick={() => copy(inviteLink(inv, { name: guestName.trim(), seats: guestSeats }))}><Copy className="me-1 h-4 w-4" />نسخ</Button>
                    <Button className="flex-1" disabled={!guestName.trim()} asChild={!!guestName.trim()}>
                      {guestName.trim() ? <a href={whatsappLink(inv, { name: guestName.trim(), seats: guestSeats })} target="_blank" rel="noreferrer"><Share2 className="me-1 h-4 w-4" />واتساب</a> : <span>واتساب</span>}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">فيديو الدعوة (طولي 9:16)</p>
                  <p className="text-xs text-muted-foreground">فيديو متحرك ~12 ثانية للحالات والستوري، بعلامة تِكله المائية.</p>
                  <Button className="w-full" onClick={makeVideo} disabled={video !== null}><Film className="me-1 h-4 w-4" />{video !== null ? `جارٍ التجهيز ${Math.round(video * 100)}%` : "تحميل الفيديو"}</Button>
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="mx-auto w-full max-w-[360px]">
            <div className="relative h-[680px] overflow-hidden rounded-[2.5rem] border-[10px] border-foreground shadow-2xl">
              <div className="h-full overflow-y-auto"><InvitationView mode="preview" inv={inv} replayKey={replay} /></div>
            </div>
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setReplay((r) => r + 1)}><RotateCcw className="me-1 h-4 w-4" />إعادة الافتتاحية</Button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default InvitationBuilder;
