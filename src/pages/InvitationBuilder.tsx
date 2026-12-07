import { useEffect, useMemo, useRef, useState } from "react";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, Copy, Download, Film, MousePointerClick, Plus, RotateCcw, Save, Search, Share2, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InvitationView, templateVars } from "@/components/invitations/InvitationView";
import { ReferenceFrame, type FrameField, type ReferenceFrameHandle } from "@/components/invitations/ReferenceFrame";
import { Motif } from "@/components/invitations/Motif";
import { INVITATION_TEMPLATES } from "@/lib/invitations/templates";
import { blankInvitation, confirmedSeats, exportRsvpsCsv, getInvitation, listRsvps, RSVP_STATUS_LABEL, saveInvitation, type InvitationData } from "@/lib/invitations/store";
import { inviteLink, whatsappLink } from "@/lib/invitations/share";
import { recordInvitationVideo, recordReferenceVideo, supportsVideoExport } from "@/lib/invitations/video";
import { displayNames, editsFor, frameData, invitationLang, referenceOf, rememberFields, replacePairs } from "@/lib/invitations/reference";
import { textsForLanguage, translateDesignText } from "@/lib/invitations/templateLanguages";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { L } from "@/i18n/bilingual";

const RSVP_STATUS_EN = { confirmed: "Attending", declined: "Declined", maybe: "Will reply later" } as const;
import { ARABIC_FONT_FACES } from "@/lib/invitations/referenceManifest";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}</span>{children}</label>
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

  const meta = referenceOf(inv.templateId);
  const frame = useRef<ReferenceFrameHandle>(null);
  const [editOn, setEditOn] = useState(false);
  const [fields, setFields] = useState<FrameField[]>([]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");

  const set = <K extends keyof InvitationData>(k: K, v: InvitationData[K]) => setInv((p) => ({ ...p, [k]: v }));
  const setName = (k: "name1" | "name2", v: string) => setInv((p) => {
    const next = { ...p, [k]: v };
    return { ...next, names: displayNames(next) };
  });
  useTranslation();
  const isAr = (i18n.language ?? "ar").startsWith("ar");
  const lang = invitationLang(inv);
  const editsKey = lang === "en" ? "tplTextsEn" : "tplTexts";
  const texts = editsFor(inv, lang);
  const setText = (key: string, v: string | null) => setInv((p) => {
    const next = { ...(editsFor(p, invitationLang(p))) };
    if (v === null) delete next[key]; else next[key] = v;
    return { ...p, [invitationLang(p) === "en" ? "tplTextsEn" : "tplTexts"]: next };
  });

  // autosave edits of an already-saved invitation on this device
  useEffect(() => {
    if (!saved) return;
    const h = setTimeout(() => saveInvitation(inv), 800);
    return () => clearTimeout(h);
  }, [inv, saved]);

  // imported design: wording + names update live, the rest reloads the page
  const replace = useMemo(() => replacePairs(inv), [inv]);
  const sendTexts = () => frame.current?.setTexts(textsForLanguage(fields, lang, texts), replace);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { sendTexts(); }, [inv.tplTexts, inv.tplTextsEn, lang, replace, fields]);
  const onFields = (f: FrameField[]) => { rememberFields(inv.templateId, f); setFields(f); };
  const reloadWanted = JSON.stringify([inv.templateId, inv.date, inv.time, inv.venue, inv.city, inv.musicUrl, inv.musicOn, inv.rsvpEnabled]);
  const [reloadKey, setReloadKey] = useState(reloadWanted);
  useEffect(() => { const h = setTimeout(() => setReloadKey(reloadWanted), 900); return () => clearTimeout(h); }, [reloadWanted]);

  /** the design's wording in the chosen language (before the customer's edits) */
  const fieldLabel = (key: string) => {
    const orig = fields.find((f) => f.key === key)?.orig ?? "";
    return translateDesignText(orig, lang) ?? orig;
  };
  const shownFields = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fields.filter((f) => !q || f.orig.toLowerCase().includes(q) || (texts[f.key] ?? "").toLowerCase().includes(q));
  }, [fields, query, texts]);

  const chooseTemplate = (templateId: string) => {
    setInv((p) => ({ ...p, templateId, tplTexts: {}, tplTextsEn: {} }));
    setFields([]); setReplay((r) => r + 1);
  };

  const save = () => {
    if (meta ? !inv.name1?.trim() : !inv.names.trim()) return toast.error(L("اكتب الأسماء أولًا","Enter the names first"));
    if (!inv.date) return toast.error(L("حدد تاريخ الحفل","Pick the event date"));
    const next = saveInvitation(meta ? { ...inv, names: displayNames(inv) } : inv);
    setInv(next);
    if (!id) navigate(`/invitations/builder/${next.id}`, { replace: true });
    toast.success(L("حُفظت الدعوة","Invitation saved"));
  };

  const copy = async (text: string) => { await navigator.clipboard.writeText(text); toast.success(L("نُسخ الرابط","Link copied")); };

  const makeVideo = async () => {
    if (!supportsVideoExport()) return toast.error(L("متصفحك لا يدعم إنشاء الفيديو — جرّب Chrome أو Safari الحديث","Your browser can’t create videos — try a recent Chrome or Safari"));
    setVideo(0);
    try {
      const { blob, ext } = meta
        ? await recordReferenceVideo(inv, meta.film, displayNames(inv), ARABIC_FONT_FACES.filter((f) => f.kind === "serif"), setVideo)
        : await recordInvitationVideo(inv, setVideo);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `دعوة-${inv.slug || "tklh"}.${ext}`; a.click();
      toast.success(L("جُهّز الفيديو","Video ready"));
    } catch { toast.error(L("تعذر إنشاء الفيديو","Couldn’t create the video")); }
    setVideo(null);
  };

  const openPick = (keys: string[]) => {
    if (!keys.length) return;
    setDraft(Object.fromEntries(keys.map((k) => [k, texts[k] ?? fieldLabel(k)])));
    setPicked(keys);
  };
  const savePick = () => {
    setInv((p) => {
      const next = { ...editsFor(p, lang) };
      Object.entries(draft).forEach(([k, v]) => { if (v.trim() === fieldLabel(k).trim()) delete next[k]; else next[k] = v; });
      return { ...p, [editsKey]: next };
    });
    setPicked(null);
  };

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-background/90 px-4 py-3 backdrop-blur">
        <Link to="/invitations" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowRight className="h-4 w-4 ltr:rotate-180" />{L("القوالب","Designs")}</Link>
        <h1 className="flex-1 text-center font-semibold text-foreground">{L("إنشاء دعوة","Create an invitation")}</h1>
        <ThemeToggle />
        <Button size="sm" onClick={save}><Save className="me-1 h-4 w-4" />{saved ? L("حفظ","Save") : L("حفظ الدعوة","Save invitation")}</Button>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-[1fr_400px]">
        <Tabs defaultValue="design" className="min-w-0">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="design">{L("القالب","Design")}</TabsTrigger>
            <TabsTrigger value="basics">{L("البيانات","Details")}</TabsTrigger>
            <TabsTrigger value="sections">{meta ? L("النصوص","Wording") : L("الأقسام","Sections")}</TabsTrigger>
            <TabsTrigger value="rsvp">{L("الحضور","RSVP")}</TabsTrigger>
            <TabsTrigger value="share">{L("المشاركة","Share")}</TabsTrigger>
          </TabsList>

          <TabsContent value="design" className="mt-4">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {INVITATION_TEMPLATES.map((t) => {
                const m = referenceOf(t.id);
                return (
                  <button key={t.id} type="button" onClick={() => chooseTemplate(t.id)}
                    className={`overflow-hidden rounded-2xl border-2 text-start transition ${inv.templateId === t.id ? "border-primary" : "border-transparent"}`}>
                    {m ? (
                      <img src={m.poster} alt="" loading="lazy" className="aspect-[9/16] w-full object-cover" />
                    ) : (
                      <div className="iv-root iv-velvet grid aspect-[9/16] place-items-center" style={templateVars(t)}>
                        <Motif kind={t.motif} className="h-6 w-20 iv-accent" />
                      </div>
                    )}
                    <p className="truncate bg-card px-2 py-1.5 text-[11px] font-medium text-foreground">{isAr ? t.nameAr : t.nameEn}</p>
                  </button>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="basics" className="mt-4 space-y-4">
            {meta ? (
              <>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">{L("لغة الدعوة","Invitation language")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {([["ar", "العربية"], ["en", "English"]] as const).map(([v, l]) => (
                      <Button key={v} type="button" variant={lang === v ? "default" : "outline"} aria-pressed={lang === v} onClick={() => set("lang", v)}>{l}</Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{L("تفتح الدعوة بهذه اللغة، ويستطيع الضيف التبديل بين العربية والإنجليزية. تعديل النصوص يُحفظ لكل لغة على حدة.","The invitation opens in this language and guests can switch between Arabic and English. Your wording is kept separately for each language.")}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={meta.sampleNames[1] ? L("الاسم الأول","First name") : L("اسم صاحب المناسبة","Guest of honour")}><Input value={inv.name1 ?? ""} maxLength={40} placeholder={meta.sampleNames[0]} onChange={(e) => setName("name1", e.target.value)} /></Field>
                  {meta.sampleNames[1] && <Field label={L("الاسم الثاني","Second name")}><Input value={inv.name2 ?? ""} maxLength={40} placeholder={meta.sampleNames[1]} onChange={(e) => setName("name2", e.target.value)} /></Field>}
                </div>
                <p className="text-xs text-muted-foreground">{L(`يظهر الاسم مكان «${meta.sampleNames.join(" و ")}» في كل أجزاء التصميم.`, `Your names replace “${meta.sampleNames.join(" & ")}” everywhere in the design.`)}</p>
                <Field label={L("الداعون (يظهر في رسالة واتساب)","Hosts (shown in the WhatsApp message)")}><Input value={inv.hosts} maxLength={120} onChange={(e) => set("hosts", e.target.value)} /></Field>
              </>
            ) : (
              <>
                <Field label={L("الداعون","Hosts")}><Input value={inv.hosts} maxLength={120} onChange={(e) => set("hosts", e.target.value)} /></Field>
                <Field label={L("عبارة الدعوة","Invitation line")}><Input value={inv.headline} maxLength={120} onChange={(e) => set("headline", e.target.value)} /></Field>
                <Field label={L("الأسماء","Names")}><Input value={inv.names} maxLength={60} onChange={(e) => set("names", e.target.value)} /></Field>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label={L("التاريخ","Date")}><Input type="date" value={inv.date} onChange={(e) => set("date", e.target.value)} /></Field>
              <Field label={L("الوقت","Time")}><Input type="time" value={inv.time} onChange={(e) => set("time", e.target.value)} /></Field>
            </div>
            {meta && <p className="text-xs text-muted-foreground">{L("التاريخ يضبط العدّ التنازلي والتقويم. لتغيير التاريخ المكتوب في التصميم افتح «النصوص» أو انقر عليه في المعاينة.","The date sets the countdown and calendar. To change the date written in the design, open “Wording” or tap it in the preview.")}</p>}
            <div className="grid grid-cols-2 gap-3">
              <Field label={L("القاعة","Venue")}><Input value={inv.venue} maxLength={80} onChange={(e) => set("venue", e.target.value)} /></Field>
              <Field label={L("المدينة / العنوان","City / address")}><Input value={inv.city} maxLength={80} onChange={(e) => set("city", e.target.value)} /></Field>
            </div>
            {meta ? (
              <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between"><Label>{L("موسيقى التصميم","Design music")}</Label><Switch checked={inv.musicOn !== false} onCheckedChange={(v) => set("musicOn", v)} /></div>
                <Field label={L("أو رابط ملف صوتي خاص بك (اختياري)","Or your own audio link (optional)")}><Input dir="ltr" value={inv.musicUrl} maxLength={300} placeholder="https://.../music.mp3" onChange={(e) => set("musicUrl", e.target.value)} /></Field>
              </div>
            ) : (
              <>
                <Field label={L("رابط الموقع في الخرائط (اختياري)","Map link (optional)")}><Input dir="ltr" value={inv.mapUrl} maxLength={300} placeholder="https://maps.google.com/..." onChange={(e) => set("mapUrl", e.target.value)} /></Field>
                <Field label={L("القسم","Section")}>
                  <div className="flex flex-wrap gap-2">
                    {([["none", L("بدون","None")], ["men", L("قسم الرجال","Men")], ["women", L("قسم النساء","Women")], ["both", L("القسمان","Both")]] as const).map(([v, l]) => (
                      <Button key={v} type="button" size="sm" variant={inv.section === v ? "default" : "outline"} onClick={() => set("section", v)}>{l}</Button>
                    ))}
                  </div>
                </Field>
              </>
            )}
          </TabsContent>

          <TabsContent value="sections" className="mt-4 space-y-6">
            {meta ? (
              <div className="space-y-4">
                <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">{L("لغة الدعوة","Invitation language")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {([["ar", "العربية"], ["en", "English"]] as const).map(([v, l]) => (
                      <Button key={v} type="button" variant={lang === v ? "default" : "outline"} aria-pressed={lang === v} onClick={() => set("lang", v)}>{l}</Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{L("تفتح الدعوة بهذه اللغة، ويستطيع الضيف التبديل بين العربية والإنجليزية. تعديل النصوص يُحفظ لكل لغة على حدة.","The invitation opens in this language and guests can switch between Arabic and English. Your wording is kept separately for each language.")}</p>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
                  <div>
                    <p className="flex items-center gap-2 font-semibold text-foreground"><MousePointerClick className="h-4 w-4" />{L("التعديل بالنقر","Tap to edit")}</p>
                    <p className="text-xs text-muted-foreground">{L("فعّله ثم انقر على أي نص في المعاينة لتغييره.","Turn it on, then tap any text in the preview to change it.")}</p>
                  </div>
                  <Switch checked={editOn} onCheckedChange={setEditOn} aria-label={L("التعديل بالنقر","Tap to edit")} />
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input className="ps-9" placeholder={L("ابحث في نصوص التصميم","Search the design wording")} value={query} onChange={(e) => setQuery(e.target.value)} />
                  </div>
                  <Button variant="outline" size="sm" disabled={!Object.keys(texts).length} onClick={() => { if (confirm(L("إعادة كل النصوص كما في التصميم؟","Restore all wording to the design default?"))) set(editsKey, {}); }}><RotateCcw className="me-1 h-4 w-4" />{L("الأصل","Default")}</Button>
                </div>
                <p className="text-xs text-muted-foreground">{L(`${fields.length} نصًا في التصميم · عدّلت ${Object.keys(texts).length}`, `${fields.length} texts in the design · ${Object.keys(texts).length} edited`)}</p>
                <div className="max-h-[60vh] space-y-3 overflow-y-auto pe-1">
                  {shownFields.map((f) => (
                    <div key={f.key} className="space-y-1">
                      <p dir="auto" className="truncate text-[11px] text-muted-foreground">{f.tag === "placeholder" ? L("نص إرشادي: ","Hint: ") : ""}{fieldLabel(f.key)}</p>
                      <div className="flex gap-2">
                        <Input dir="auto" value={texts[f.key] ?? ""} placeholder={fieldLabel(f.key)} maxLength={400} onChange={(e) => setText(f.key, e.target.value === "" ? null : e.target.value)} />
                        {texts[f.key] !== undefined && <Button size="icon" variant="ghost" aria-label={L("إرجاع النص الأصلي","Restore default")} onClick={() => setText(f.key, null)}><RotateCcw className="h-4 w-4" /></Button>}
                      </div>
                    </div>
                  ))}
                  {!fields.length && <p className="text-sm text-muted-foreground">{L("جارٍ تحميل نصوص التصميم…","Loading the design wording…")}</p>}
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between"><Label>{L("رسالة لكم","A letter")}</Label><Switch checked={inv.showLetter} onCheckedChange={(v) => set("showLetter", v)} /></div>
                  {inv.showLetter && <Textarea rows={3} maxLength={600} value={inv.letter} onChange={(e) => set("letter", e.target.value)} />}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between"><Label>{L("برنامج الحفل (حتى 6 فقرات)","Programme (up to 6 items)")}</Label><Switch checked={inv.showTimeline} onCheckedChange={(v) => set("showTimeline", v)} /></div>
                  {inv.showTimeline && (
                    <>
                      {inv.timeline.map((x, i) => (
                        <div key={i} className="flex gap-2">
                          <Input type="time" className="w-32" value={x.time} onChange={(e) => set("timeline", inv.timeline.map((y, j) => (j === i ? { ...y, time: e.target.value } : y)))} />
                          <Input value={x.title} maxLength={60} onChange={(e) => set("timeline", inv.timeline.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)))} />
                          <Button size="icon" variant="ghost" aria-label={L("حذف","Delete")} onClick={() => set("timeline", inv.timeline.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      ))}
                      {inv.timeline.length < 6 && <Button size="sm" variant="outline" onClick={() => set("timeline", [...inv.timeline, { time: "22:00", title: "" }])}><Plus className="me-1 h-4 w-4" />{L("فقرة","Item")}</Button>}
                    </>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between"><Label>{L("قواعد اللباس","Dress code")}</Label><Switch checked={inv.showDress} onCheckedChange={(v) => set("showDress", v)} /></div>
                  {inv.showDress && (
                    <>
                      <div className="flex gap-2">
                        {inv.dressColors.map((c, i) => <input key={i} type="color" aria-label={L(`لون ${i + 1}`, `Colour ${i + 1}`)} value={c} className="h-10 w-10 cursor-pointer rounded-full border border-border" onChange={(e) => set("dressColors", inv.dressColors.map((y, j) => (j === i ? e.target.value : y)))} />)}
                        {inv.dressColors.length < 5 && <Button size="icon" variant="outline" aria-label={L("إضافة لون","Add colour")} onClick={() => set("dressColors", [...inv.dressColors, "#ffffff"])}><Plus className="h-4 w-4" /></Button>}
                        {inv.dressColors.length > 1 && <Button size="icon" variant="ghost" aria-label={L("حذف لون","Remove colour")} onClick={() => set("dressColors", inv.dressColors.slice(0, -1))}><Trash2 className="h-4 w-4" /></Button>}
                      </div>
                      <Input value={inv.dressNote} maxLength={120} onChange={(e) => set("dressNote", e.target.value)} />
                    </>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between"><Label>{L("ملاحظات الحفل","Notes")}</Label><Switch checked={inv.showNotes} onCheckedChange={(v) => set("showNotes", v)} /></div>
                  {inv.showNotes && (
                    <>
                      {inv.notes.map((n, i) => (
                        <div key={i} className="flex gap-2">
                          <Input value={n} maxLength={120} onChange={(e) => set("notes", inv.notes.map((y, j) => (j === i ? e.target.value : y)))} />
                          <Button size="icon" variant="ghost" aria-label={L("حذف","Delete")} onClick={() => set("notes", inv.notes.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      ))}
                      {inv.notes.length < 6 && <Button size="sm" variant="outline" onClick={() => set("notes", [...inv.notes, ""])}><Plus className="me-1 h-4 w-4" />{L("ملاحظة","Note")}</Button>}
                    </>
                  )}
                </div>
                <Field label={L("موسيقى خلفية — رابط ملف صوتي (اختياري)","Background music — audio link (optional)")}><Input dir="ltr" value={inv.musicUrl} maxLength={300} placeholder="https://.../music.mp3" onChange={(e) => set("musicUrl", e.target.value)} /></Field>
              </>
            )}
          </TabsContent>

          <TabsContent value="rsvp" className="mt-4 space-y-4">
            <div className="flex items-center justify-between"><Label>{L("تفعيل تأكيد الحضور والاعتذار","Enable accept / decline replies")}</Label><Switch checked={inv.rsvpEnabled} onCheckedChange={(v) => set("rsvpEnabled", v)} /></div>
            {inv.rsvpEnabled && (
              <>
                <div className="flex items-center justify-between"><Label>{L("تحديد عدد أقصى للحضور","Limit the number of guests")}</Label><Switch checked={inv.maxGuests != null} onCheckedChange={(v) => set("maxGuests", v ? 200 : null)} /></div>
                {inv.maxGuests != null && <Field label={L("الحد الأقصى للمقاعد","Maximum seats")}><Input type="number" min={1} max={5000} value={inv.maxGuests} onChange={(e) => set("maxGuests", Math.max(1, Math.min(5000, Number(e.target.value) || 1)))} /></Field>}
                <Field label={L("رسالة اكتمال العدد","“Fully booked” message")}><Input value={inv.fullMessage} maxLength={140} onChange={(e) => set("fullMessage", e.target.value)} /></Field>
              </>
            )}
            {saved && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="flex items-center gap-2 font-semibold text-foreground"><Users className="h-4 w-4" />{L("كشف الضيوف","Guest list")}</p>
                  <Button size="sm" variant="outline" disabled={!rsvps.length} onClick={() => exportRsvpsCsv(inv, rsvps)}><Download className="me-1 h-4 w-4" />{L("تصدير Excel","Export Excel")}</Button>
                </div>
                <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-secondary p-2"><p className="text-xl font-bold text-foreground">{confirmedSeats(rsvps)}</p><p className="text-[11px] text-muted-foreground">{L("مقعد مؤكد","confirmed seats")}</p></div>
                  <div className="rounded-xl bg-secondary p-2"><p className="text-xl font-bold text-foreground">{rsvps.filter((r) => r.status === "declined").length}</p><p className="text-[11px] text-muted-foreground">{L("معتذر","declined")}</p></div>
                  <div className="rounded-xl bg-secondary p-2"><p className="text-xl font-bold text-foreground">{inv.maxGuests != null ? Math.max(0, inv.maxGuests - confirmedSeats(rsvps)) : "∞"}</p><p className="text-[11px] text-muted-foreground">{L("متبقٍ","remaining")}</p></div>
                </div>
                {rsvps.length === 0 ? <p className="text-sm text-muted-foreground">{L("لا توجد ردود بعد.","No replies yet.")}</p> : (
                  <ul className="max-h-60 divide-y divide-border overflow-y-auto text-sm">
                    {rsvps.map((r) => <li key={r.id} className="flex justify-between py-2"><span className="text-foreground">{r.guestName}</span><span className="text-muted-foreground">{r.status === "confirmed" ? `${L("حاضر","Attending")} · ${r.seats}` : isAr ? RSVP_STATUS_LABEL[r.status] : RSVP_STATUS_EN[r.status]}</span></li>)}
                  </ul>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="share" className="mt-4 space-y-5">
            {!saved ? <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">{L("احفظ الدعوة أولًا للحصول على الرابط والفيديو.","Save the invitation first to get the link and video.")}</p> : (
              <>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">{L("الرابط العام","Public link")}</p>
                  <div className="flex gap-2">
                    <Button className="flex-1" variant="outline" onClick={() => copy(inviteLink(inv))}><Copy className="me-1 h-4 w-4" />{L("نسخ الرابط","Copy link")}</Button>
                    <Button className="flex-1" asChild><a href={whatsappLink(inv)} target="_blank" rel="noreferrer"><Share2 className="me-1 h-4 w-4" />{L("واتساب","WhatsApp")}</a></Button>
                  </div>
                  <Button variant="link" className="px-0" asChild><a href={inviteLink(inv)} target="_blank" rel="noreferrer">{L("افتح الدعوة كضيف","Open as a guest")}</a></Button>
                </div>
                <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">{L("دعوة باسم الضيف","Named guest invitation")}</p>
                  <p className="text-xs text-muted-foreground">{L("تظهر الدعوة باسم الضيف ويُحدد له عدد المقاعد.","The invitation shows the guest’s name with their own seat count.")}</p>
                  <div className="flex gap-2">
                    <Input placeholder={L("مثال: أبو سلطان","e.g. The Smith family")} value={guestName} maxLength={60} onChange={(e) => setGuestName(e.target.value)} />
                    <Input type="number" min={1} max={20} className="w-20" value={guestSeats} onChange={(e) => setGuestSeats(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} aria-label={L("عدد المقاعد","Seats")} />
                  </div>
                  <div className="flex gap-2">
                    <Button className="flex-1" variant="outline" disabled={!guestName.trim()} onClick={() => copy(inviteLink(inv, { name: guestName.trim(), seats: guestSeats }))}><Copy className="me-1 h-4 w-4" />{L("نسخ","Copy")}</Button>
                    <Button className="flex-1" disabled={!guestName.trim()} asChild={!!guestName.trim()}>
                      {guestName.trim() ? <a href={whatsappLink(inv, { name: guestName.trim(), seats: guestSeats })} target="_blank" rel="noreferrer"><Share2 className="me-1 h-4 w-4" />{L("واتساب","WhatsApp")}</a> : <span>{L("واتساب","WhatsApp")}</span>}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">{L("فيديو الدعوة (طولي 9:16)","Invitation video (vertical 9:16)")}</p>
                  <p className="text-xs text-muted-foreground">{meta ? L("فيلم افتتاح التصميم نفسه مع أسمائكم والتاريخ، بعلامة تِكله المائية.","The design’s own opening film with your names and date, with the TKLH watermark.") : L("فيديو متحرك ~12 ثانية للحالات والستوري، بعلامة تِكله المائية.","A ~12 second animated video for status and stories, with the TKLH watermark.")}</p>
                  <Button className="w-full" onClick={makeVideo} disabled={video !== null}><Film className="me-1 h-4 w-4" />{video !== null ? `${L("جارٍ التجهيز","Preparing")} ${Math.round(video * 100)}%` : L("تحميل الفيديو","Download video")}</Button>
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="mx-auto w-full max-w-[360px]">
            <div className="relative h-[680px] overflow-hidden rounded-[2.5rem] border-[10px] border-foreground bg-foreground shadow-2xl">
              {meta ? (
                <ReferenceFrame
                  ref={frame}
                  templateId={inv.templateId}
                  data={frameData(inv, "edit", {}, lang)}
                  reloadKey={`${reloadKey}|${replay}`}
                  editOn={editOn}
                  title={L("معاينة الدعوة","Invitation preview")}
                  onFields={onFields}
                  onPick={openPick}
                  onStale={() => setReplay((r) => r + 1)}
                />
              ) : (
                <div className="h-full overflow-y-auto bg-background"><InvitationView mode="preview" inv={inv} replayKey={replay} /></div>
              )}
            </div>
            {meta && editOn && <p className="mt-2 text-center text-xs text-muted-foreground">{L("وضع التعديل: انقر على أي نص لتغييره.","Edit mode: tap any text to change it.")}</p>}
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setReplay((r) => r + 1)}><RotateCcw className="me-1 h-4 w-4" />{L("إعادة الافتتاحية","Replay opening")}</Button>
          </div>
        </aside>
      </div>

      <Dialog open={!!picked} onOpenChange={(o) => !o && setPicked(null)}>
        <DialogContent dir={isAr ? "rtl" : "ltr"} className="max-w-md">
          <DialogHeader><DialogTitle>{L("تعديل النص","Edit text")}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {picked?.map((k) => (
              <div key={k} className="space-y-1">
                <p dir="auto" className="text-[11px] text-muted-foreground">{L("الأصل","Original")}: {fields.find((f) => f.key === k)?.orig ?? ""}</p>
                <Textarea dir="auto" rows={2} maxLength={400} value={draft[k] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} autoFocus />
              </div>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDraft(Object.fromEntries((picked ?? []).map((k) => [k, fieldLabel(k)])))}>{L("النص الأصلي","Default text")}</Button>
            <Button onClick={savePick}>{L("حفظ","Save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default InvitationBuilder;
