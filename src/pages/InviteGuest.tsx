import { useMemo, useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { InvitationView } from "@/components/invitations/InvitationView";
import { ReferenceFrame } from "@/components/invitations/ReferenceFrame";
import { getInvitationBySlug, isFull, listRsvps, submitRsvp } from "@/lib/invitations/store";
import { decodeInvitation, inviteLink } from "@/lib/invitations/share";
import { displayNames, frameData, isReferenceTemplate, rsvpFromTemplate } from "@/lib/invitations/reference";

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
  const rsvps = useMemo(() => (inv ? listRsvps(inv.id) : []), [inv, tick]);

  const guest = (params.get("g") || "").trim().slice(0, 60) || undefined;
  const seatsParam = Number(params.get("seats"));
  const seatLimit = Number.isFinite(seatsParam) && seatsParam > 0 ? Math.min(20, Math.floor(seatsParam)) : null;

  if (!inv) {
    return <div dir="rtl" className="grid min-h-screen place-items-center bg-background p-8 text-center text-muted-foreground">الدعوة غير موجودة أو انتهت صلاحية الرابط.</div>;
  }
  const names = isReferenceTemplate(inv.templateId) ? displayNames(inv) : inv.names;
  return (
    <>
      <Helmet>
        <title>{`${names} — دعوة`}</title>
        <meta name="description" content={`${inv.hosts} ${inv.headline}`} />
        <meta property="og:title" content={`دعوة ${names}`} />
        <meta name="robots" content="noindex" />
      </Helmet>
      {isReferenceTemplate(inv.templateId) ? (
        <div className="fixed inset-0">
          <ReferenceFrame
            templateId={inv.templateId}
            guestName={guest}
            title={`دعوة ${names}`}
            data={frameData(inv, "guest", {
              full: isFull(inv, rsvps),
              fullMessage: inv.fullMessage,
              inviteUrl: inviteLink(inv, guest ? { name: guest, seats: seatLimit ?? undefined } : undefined),
            })}
            onRsvp={(response) => {
              const res = submitRsvp(inv, rsvpFromTemplate(response), seatLimit);
              if (res.ok === true) { setTick((x) => x + 1); return { ok: true }; }
              const message = res.reason === "full" ? inv.fullMessage
                : res.reason === "seat_limit" ? `عدد المقاعد المخصصة لك ${seatLimit} — عدّل عدد المرافقين`
                : res.reason === "closed" ? "تأكيد الحضور مغلق لهذه الدعوة"
                : "اكتب اسمك كاملًا ثم أرسل الرد";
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
