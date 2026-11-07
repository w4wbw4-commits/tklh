import { useMemo, useRef, useState, type CSSProperties } from "react";
import { CalendarPlus, MapPin, Music, Pause, Send, Check } from "lucide-react";
import type { InvitationData, Rsvp } from "@/lib/invitations/store";
import { confirmedSeats, isFull, submitRsvp } from "@/lib/invitations/store";
import { FONT_STACK, coverInk, getTemplate, type InvitationTemplate } from "@/lib/invitations/templates";
import { downloadIcs, formatArabicDate, formatTime12, googleCalendarUrl } from "@/lib/invitations/ics";
import { Motif } from "./Motif";
import { ScratchReveal } from "./ScratchReveal";
import "@/styles/invitations.css";

interface Props {
  inv: InvitationData;
  guestName?: string;
  seatLimit?: number | null;
  rsvps?: Rsvp[];
  /** preview = inside the builder (RSVP submits are not saved) */
  mode: "preview" | "guest";
  onRsvpSaved?: () => void;
  replayKey?: number;
}

export const templateVars = (t: InvitationTemplate): CSSProperties => ({
  ["--iv-bg" as string]: t.palette.bg,
  ["--iv-surface" as string]: t.palette.surface,
  ["--iv-ink" as string]: t.palette.ink,
  ["--iv-accent" as string]: t.palette.accent,
  ["--iv-soft" as string]: t.palette.soft,
  ["--iv-cover" as string]: t.palette.cover,
  ["--iv-font" as string]: FONT_STACK[t.fontDisplay],
});

const SECTION_LABEL = { none: "", men: "قسم الرجال", women: "قسم النساء", both: "قسما الرجال والنساء" } as const;

const Cover = ({ t, guestName, names, onOpen, opened }: { t: InvitationTemplate; guestName?: string; names: string; onOpen: () => void; opened: boolean }) => {
  const text = (
    <div className="iv-cover-text px-8 text-center" style={{ color: coverInk(t), ["--iv-soft" as string]: coverInk(t) }}>
      <Motif kind={t.motif} className="mx-auto mb-4 h-8 w-32 iv-accent" />
      {guestName && <p className="mb-2 text-sm iv-soft">{guestName}، هذه الدعوة لك</p>}
      <p className="iv-display text-3xl">{names}</p>
      <p className="mt-6 text-xs tracking-widest iv-soft">انقر لفتح الدعوة</p>
    </div>
  );
  const cls = `iv-cover ${opened ? "is-gone" : ""} ${t.opening === "gate" ? "iv-gate" : ""}`;
  const velvet = "iv-velvet";
  return (
    <div className={cls} onClick={onOpen} role="button" aria-label="فتح الدعوة" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onOpen()}>
      {(t.opening === "curtain" || t.opening === "gate" || t.opening === "bisht") && (
        <>
          <div className={`iv-panel l ${velvet}`} style={t.opening === "bisht" ? { borderInlineEnd: `6px double ${t.palette.accent}` } : t.opening === "curtain" ? { backgroundImage: `repeating-linear-gradient(90deg, rgba(0,0,0,.18) 0 6px, transparent 6px 22px)` } : undefined} />
          <div className={`iv-panel r ${velvet}`} style={t.opening === "bisht" ? { borderInlineStart: `6px double ${t.palette.accent}` } : t.opening === "curtain" ? { backgroundImage: `repeating-linear-gradient(90deg, rgba(0,0,0,.18) 0 6px, transparent 6px 22px)` } : undefined} />
        </>
      )}
      {t.opening === "envelope" && (
        <>
          <div className={`iv-sheet ${velvet}`} />
          <div className="iv-flap iv-fade-all" style={{ background: `color-mix(in srgb, ${t.palette.cover} 85%, black)` }} />
        </>
      )}
      {t.opening === "box" && (
        <>
          <div className={`iv-lid ${velvet}`} style={{ borderBottom: `3px solid ${t.palette.accent}` }} />
          <div className={`iv-base ${velvet}`} />
        </>
      )}
      {(t.opening === "seal" || t.opening === "mirror") && (
        <div className={`iv-sheet ${velvet}`}>
          {t.opening === "mirror" && <div className="iv-shimmer" />}
        </div>
      )}
      <div className="relative z-[4] flex flex-col items-center">
        {t.opening === "seal" && <div className="iv-seal mb-6"><span className="iv-display text-2xl" style={{ color: t.palette.bg }}>{names.trim().charAt(0)}</span></div>}
        {text}
      </div>
    </div>
  );
};

const Section = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
  <section className="iv-rise px-6 py-10 text-center">
    <h2 className="iv-display text-2xl iv-accent">{title}</h2>
    {sub && <p className="mt-1 text-xs iv-soft">{sub}</p>}
    <div className="mx-auto my-5 w-24 iv-rule" />
    {children}
  </section>
);

export const InvitationView = ({ inv, guestName, seatLimit, rsvps = [], mode, onRsvpSaved, replayKey = 0 }: Props) => {
  const t = getTemplate(inv.templateId);
  const [openedKey, setOpenedKey] = useState(-1);
  const opened = openedKey === replayKey;
  const [letterOpen, setLetterOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const rsvpRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState({ name: guestName ?? "", phone: "", seats: 1, note: "" });
  const [status, setStatus] = useState<"idle" | "saved-yes" | "saved-no">("idle");
  const [error, setError] = useState("");

  const taken = confirmedSeats(rsvps);
  const full = isFull(inv, rsvps);
  const maxSeats = Math.max(1, Math.min(seatLimit ?? 10, inv.maxGuests != null ? Math.max(1, inv.maxGuests - taken) : 10));

  const open = () => {
    setOpenedKey(replayKey);
    if (inv.musicUrl && audio.current) { audio.current.play().then(() => setPlaying(true)).catch(() => {}); }
  };

  const reply = (s: "confirmed" | "declined") => {
    setError("");
    if (mode === "preview") { setStatus(s === "confirmed" ? "saved-yes" : "saved-no"); return; }
    const res = submitRsvp(inv, { guestName: form.name, phone: form.phone, status: s, seats: form.seats, note: form.note }, seatLimit);
    if (res.ok === true) { setStatus(s === "confirmed" ? "saved-yes" : "saved-no"); onRsvpSaved?.(); return; }
    setError({ closed: "الردود مغلقة", full: inv.fullMessage, seat_limit: `هذه الدعوة لـ ${seatLimit} أشخاص كحد أقصى`, invalid: "يرجى كتابة الاسم وعدد الحضور بشكل صحيح" }[(res as { reason: "closed" | "full" | "seat_limit" | "invalid" }).reason]);
  };

  const dateText = useMemo(() => formatArabicDate(inv.date) || "التاريخ يُحدد لاحقًا", [inv.date]);

  return (
    <div dir="rtl" className={`iv-root relative min-h-full ${opened ? "is-opened" : ""}`} style={templateVars(t)}>
      <Cover key={replayKey} t={t} guestName={guestName} names={inv.names} onOpen={open} opened={opened} />
      {inv.musicUrl && <audio ref={audio} src={inv.musicUrl} loop preload="none" />}

      <div className={opened ? "" : "h-[100svh] overflow-hidden"}>
        {/* Hero */}
        <header className="flex min-h-[88svh] flex-col items-center justify-center px-6 text-center">
          <Motif kind={t.motif} className="mb-6 h-10 w-40 iv-accent iv-rise" />
          {guestName && <p className="iv-rise mb-3 text-sm iv-soft">حضرة {guestName} الكريم</p>}
          <p className="iv-rise text-sm iv-soft">{inv.hosts}</p>
          <p className="iv-rise mt-2 text-sm">{inv.headline}</p>
          <h1 className="iv-ink iv-display mt-6 text-5xl leading-tight">{inv.names}</h1>
          <div className="iv-rise mx-auto my-6 w-32 iv-rule" />
          <p className="iv-rise text-base">{dateText}</p>
          <p className="iv-rise mt-1 text-sm iv-soft">{[inv.venue, inv.city].filter(Boolean).join(" · ")}</p>
          {inv.section !== "none" && <p className="iv-rise mt-3 rounded-full border px-3 py-1 text-xs iv-accent" style={{ borderColor: t.palette.accent }}>{SECTION_LABEL[inv.section]}</p>}
        </header>

        {inv.showLetter && inv.letter && (
          <Section title="رسالة لكم" sub="منّا إليكم">
            <button type="button" onClick={() => setLetterOpen((v) => !v)} className={`iv-card iv-letter mx-auto block w-full max-w-sm rounded-2xl p-6 text-start shadow-lg ${letterOpen ? "open" : ""}`}>
              {letterOpen ? <p className="iv-display whitespace-pre-line text-lg leading-loose">{inv.letter}</p> : <p className="text-center text-sm iv-soft">بطاقة بانتظارك — انقر لقراءتها</p>}
            </button>
          </Section>
        )}

        <Section title="احفظوا التاريخ" sub="نرجو حجز هذا اليوم لنا">
          <ScratchReveal color={t.palette.cover}>
            <div className="iv-card rounded-2xl px-6 py-8">
              <p className="iv-display text-3xl">{dateText}</p>
              {inv.time && <p className="mt-2 iv-soft">{formatTime12(inv.time)}</p>}
            </div>
          </ScratchReveal>
          {inv.date && (
            <div className="mt-5 flex justify-center gap-2">
              <button type="button" className="iv-btn-ghost text-xs" onClick={() => downloadIcs(inv)}><CalendarPlus className="me-1 inline h-4 w-4" />تقويم آبل</button>
              <a className="iv-btn-ghost text-xs" href={googleCalendarUrl(inv)} target="_blank" rel="noreferrer">تقويم قوقل</a>
            </div>
          )}
        </Section>

        {inv.showTimeline && inv.timeline.some((x) => x.title) && (
          <Section title="برنامج الحفل">
            <ol className="mx-auto max-w-xs space-y-5 border-s ps-6 text-start" style={{ borderColor: t.palette.accent }}>
              {inv.timeline.filter((x) => x.title).map((x, i) => (
                <li key={i} className="relative">
                  <span className="absolute -start-[1.95rem] top-1.5 h-3 w-3 rounded-full" style={{ background: t.palette.accent }} />
                  <p className="text-xs iv-soft">{formatTime12(x.time)}</p>
                  <p className="iv-display text-lg">{x.title}</p>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {(inv.venue || inv.mapUrl) && (
          <Section title="الموقع">
            <p className="iv-display text-xl">{inv.venue}</p>
            <p className="mt-1 text-sm iv-soft">{inv.city}</p>
            <a className="iv-btn mt-5 inline-flex items-center gap-2 text-sm" target="_blank" rel="noreferrer"
              href={inv.mapUrl || `https://maps.google.com/?q=${encodeURIComponent([inv.venue, inv.city].join(" "))}`}>
              <MapPin className="h-4 w-4" /> افتح في الخرائط
            </a>
          </Section>
        )}

        {inv.showDress && (
          <Section title="قواعد اللباس">
            <div className="flex justify-center gap-3">
              {inv.dressColors.map((c, i) => <span key={i} className="h-10 w-10 rounded-full border shadow" style={{ background: c, borderColor: t.palette.accent }} />)}
            </div>
            {inv.dressNote && <p className="mt-4 text-sm iv-soft">{inv.dressNote}</p>}
          </Section>
        )}

        {inv.showNotes && inv.notes.filter(Boolean).length > 0 && (
          <Section title="ملاحظات الحفل">
            <ul className="mx-auto max-w-sm space-y-2">
              {inv.notes.filter(Boolean).map((n, i) => <li key={i} className="iv-card rounded-xl px-4 py-3 text-sm">{n}</li>)}
            </ul>
          </Section>
        )}

        {inv.rsvpEnabled && (
          <div ref={rsvpRef}>
            <Section title="هل ستشاركوننا؟" sub={inv.maxGuests != null ? `${taken} من ${inv.maxGuests} مقعدًا مؤكدًا` : `${taken} ضيفًا أكدوا الحضور`}>
              {status !== "idle" ? (
                <div className="iv-card mx-auto max-w-sm rounded-2xl p-6">
                  <Check className="mx-auto h-8 w-8 iv-accent" />
                  <p className="mt-3 iv-display text-xl">{status === "saved-yes" ? "تم تأكيد حضوركم، بانتظاركم" : "وصل اعتذاركم، شكرًا لكم"}</p>
                  {mode === "preview" && <p className="mt-2 text-xs iv-soft">(معاينة — لم يُحفظ الرد)</p>}
                  <button type="button" className="mt-4 text-xs underline iv-soft" onClick={() => setStatus("idle")}>تعديل ردّي</button>
                </div>
              ) : full ? (
                <p className="iv-card mx-auto max-w-sm rounded-2xl p-6 iv-display text-lg">{inv.fullMessage}</p>
              ) : (
                <div className="iv-card mx-auto max-w-sm space-y-3 rounded-2xl p-5 text-start">
                  <input className="iv-input" placeholder="الاسم الكريم" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  <input className="iv-input" placeholder="رقم الجوال (لتعديل الرد لاحقًا)" inputMode="tel" value={form.phone} maxLength={20} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  <label className="flex items-center justify-between text-sm">
                    <span>عدد الحضور {seatLimit ? `(حتى ${seatLimit})` : ""}</span>
                    <select className="iv-input !w-24" value={form.seats} onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })}>
                      {Array.from({ length: maxSeats }, (_, i) => i + 1).map((n) => <option key={n} value={n} style={{ color: "#000" }}>{n}</option>)}
                    </select>
                  </label>
                  <textarea className="iv-input" rows={2} placeholder="تهنئة أو ملاحظة (اختياري)" value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  {error && <p className="text-sm" style={{ color: t.palette.accent }}>{error}</p>}
                  <div className="flex gap-2 pt-1">
                    <button type="button" className="iv-btn flex-1" onClick={() => reply("confirmed")}>سأحضر بإذن الله</button>
                    <button type="button" className="iv-btn-ghost flex-1" onClick={() => reply("declined")}>أعتذر</button>
                  </div>
                </div>
              )}
            </Section>
          </div>
        )}

        <footer className="px-6 pb-28 pt-6 text-center text-xs iv-soft">
          <Motif kind={t.motif} className="mx-auto mb-3 h-6 w-24 iv-accent" />
          صُممت عبر تِكله • TKLH
        </footer>
      </div>

      {/* Floating dock */}
      {opened && (
        <nav className="sticky bottom-3 z-20 mx-auto flex w-max gap-1 rounded-full p-1.5 shadow-xl iv-card">
          {inv.date && <button type="button" aria-label="أضف للتقويم" className="rounded-full p-2.5" onClick={() => downloadIcs(inv)}><CalendarPlus className="h-5 w-5" /></button>}
          {inv.rsvpEnabled && <button type="button" aria-label="تأكيد الحضور" className="rounded-full p-2.5" onClick={() => rsvpRef.current?.scrollIntoView({ behavior: "smooth" })}><Send className="h-5 w-5" /></button>}
          {inv.musicUrl && <button type="button" aria-label="الموسيقى" className="rounded-full p-2.5" onClick={() => { const a = audio.current; if (!a) return; if (a.paused) { a.play(); setPlaying(true); } else { a.pause(); setPlaying(false); } }}>{playing ? <Pause className="h-5 w-5" /> : <Music className="h-5 w-5" />}</button>}
        </nav>
      )}
    </div>
  );
};
