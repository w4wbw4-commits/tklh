import { useMemo, useRef, useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { InvitationView } from "@/components/invitations/InvitationView";
import { ReferenceFrame, type FrameField, type ReferenceFrameHandle } from "@/components/invitations/ReferenceFrame";
import type { InviteLang } from "@/lib/invitations/templateLanguages";
import { getInvitationBySlug, isFull, listRsvps, submitRsvp } from "@/lib/invitations/store";
import { decodeInvitation, inviteLink } from "@/lib/invitations/share";
import { displayNames, frameData, invitationLang, isReferenceTemplate, languageTexts, rememberFields, replacePairs, rsvpFromTemplate } from "@/lib/invitations/reference";

/** Guest-facing invitation: full-screen, no site navigation. */
const InviteGuest = () => {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const inv = useMemo(() => {
    const local = getInvitationBySlug(slug);
    if (local) return local;
    const m = hash.match(/d=([^&]+)/);
    return m ? decodeInvitation(m[1]) : null;
  }, [slug, hash]);
  const [tick, setTick] = useState(0);
  const frame = useRef<ReferenceFrameHandle>(null);
  const [langPick, setLangPick] = useState<InviteLang | null>(() => (params.get("lang") === "en" ? "en" : params.get("lang") === "ar" ? "ar" : null));
  const [stale, setStale] = useState(0);
  const rsvps = useMemo(() => (inv ? listRsvps(inv.id) : []), [inv, tick]);

  const guest = (params.get("g") || "").trim().slice(0, 60) || undefined;
  const seatsParam = Number(params.get("seats"));
  const seatLimit = Number.isFinite(seatsParam) && seatsParam > 0 ? Math.min(20, Math.floor(seatsParam)) : null;

  if (!inv) {
    return <div dir="rtl" className="grid min-h-screen place-items-center bg-background p-8 text-center text-muted-foreground">الدعوة غير موجودة أو انتهت صلاحية الرابط.<br />This invitation was not found or the link has expired.</div>;
  }
  const names = isReferenceTemplate(inv.templateId) ? displayNames(inv) : inv.names;
  const lang: InviteLang = langPick ?? invitationLang(inv);
  const ar = lang === "ar";
  const switchLang = (next: InviteLang) => {
    setLangPick(next);
    frame.current?.setTexts(languageTexts(inv, next), replacePairs(inv));
  };
  const onFields = (f: FrameField[]) => {
    rememberFields(inv.templateId, f);
    frame.current?.setTexts(languageTexts(inv, lang), replacePairs(inv));
  };
  return (
    <>
      <Helmet>
        <title>{`${names} · ${ar ? "دعوة" : "Invitation"} · ${ar ? "تِكله" : "TKLH"}`}</title>
        <meta name="description" content={`${inv.hosts} ${inv.headline}`} />
        <meta property="og:title" content={`دعوة ${names}`} />
        <meta name="robots" content="noindex" />
      </Helmet>
      {isReferenceTemplate(inv.templateId) ? (
        <div className="fixed inset-0">
          <div dir="ltr" role="group" aria-label={ar ? "لغة الدعوة" : "Invitation language"}
            className="absolute end-3 top-3 z-10 flex overflow-hidden rounded-full border border-border/40 bg-background/70 text-xs font-semibold shadow-sm backdrop-blur">
            {([["ar", "عربي"], ["en", "EN"]] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={lang === v} onClick={() => switchLang(v)}
                className={`px-3 py-1.5 transition ${lang === v ? "bg-primary text-primary-foreground" : "text-foreground"}`}>{l}</button>
            ))}
          </div>
          <ReferenceFrame
            ref={frame}
            reloadKey={String(stale)}
            onFields={onFields}
            onStale={() => setStale((x) => x + 1)}
            templateId={inv.templateId}
            guestName={guest}
            title={ar ? `دعوة ${names}` : `Invitation — ${names}`}
            data={frameData(inv, "guest", {
              full: isFull(inv, rsvps),
              fullMessage: inv.fullMessage,
              inviteUrl: inviteLink(inv, guest ? { name: guest, seats: seatLimit ?? undefined } : undefined),
            }, lang)}
            onRsvp={(response) => {
              const res = submitRsvp(inv, rsvpFromTemplate(response), seatLimit);
              if (res.ok === true) { setTick((x) => x + 1); return { ok: true }; }
              const message = res.reason === "full" ? inv.fullMessage
                : res.reason === "seat_limit" ? (ar ? `عدد المقاعد المخصصة لك ${seatLimit} — عدّل عدد المرافقين` : `You have ${seatLimit} seats — please adjust your guests`)
                : res.reason === "closed" ? (ar ? "تأكيد الحضور مغلق لهذه الدعوة" : "Replies are closed for this invitation")
                : ar ? "اكتب اسمك كاملًا ثم أرسل الرد" : "Write your full name, then send your reply";
              return { ok: false, message };
            }}
          />
        </div>
      ) : (
        <div className="mx-auto min-h-screen max-w-md">
          <InvitationView mode="guest" inv={inv} guestName={guest} seatLimit={seatLimit} rsvps={rsvps} onRsvpSaved={() => setTick((x) => x + 1)} />
        </div>
      )}
    </>
  );
};

export default InviteGuest;
