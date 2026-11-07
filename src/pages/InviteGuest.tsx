import { useMemo, useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { InvitationView } from "@/components/invitations/InvitationView";
import { getInvitationBySlug, listRsvps } from "@/lib/invitations/store";
import { decodeInvitation } from "@/lib/invitations/share";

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
  return (
    <>
      <Helmet>
        <title>{`${inv.names} — دعوة`}</title>
        <meta name="description" content={`${inv.hosts} ${inv.headline}`} />
        <meta property="og:title" content={`دعوة ${inv.names}`} />
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="mx-auto min-h-screen max-w-md">
        <InvitationView mode="guest" inv={inv} guestName={guest} seatLimit={seatLimit} rsvps={rsvps} onRsvpSaved={() => setTick((x) => x + 1)} />
      </div>
    </>
  );
};

export default InviteGuest;
