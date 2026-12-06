import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/hooks/useAuth";
import { SURVEY_SETTINGS } from "@/design/survey";
import { FOUNDER_TEXT } from "@/design/founders";
import { fetchIsStaffAccount, fetchMyFirstName, fetchMySeat, reserveSeat, type SeatResult } from "@/lib/survey/api";
import { clearSeatCache, hasContactConsent, loadDraft, saveSeatCache, setContactConsent } from "@/lib/survey/session";
import { trackSurvey } from "@/lib/survey/track";
import { Arrow, Countdown, Socials, StageHero, SURVEY_TEXT, useTx } from "@/components/tekillah/survey/parts";
import ogImage from "@/assets/survey-og.png.asset.json";

const AUTH_PATH = "/auth?redirect=/survey/seat";

/** The founding-membership page: the stage, the member's number, the countdown. */
const SurveySeat = () => {
  const { tx, ar, dir } = useTx();
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const n = SURVEY_SETTINGS.seats;
  const [draft] = useState(() => loadDraft());
  const [agreed, setAgreed] = useState(false);
  const [needConsent, setNeedConsent] = useState(false);
  const autoTried = useRef(false);

  const uid = user?.id;
  const seatQ = useQuery({ queryKey: ["founding-seat", uid], queryFn: () => fetchMySeat(uid!), enabled: !!uid });
  const staffQ = useQuery({ queryKey: ["founding-staff", uid], queryFn: () => fetchIsStaffAccount(uid!), enabled: !!uid });
  const nameQ = useQuery({ queryKey: ["founding-name", uid], queryFn: () => fetchMyFirstName(uid!), enabled: !!uid });

  const reserve = useMutation({
    mutationFn: () => reserveSeat(draft.done?.id ?? null, draft.utm),
    onSuccess: (r: SeatResult) => {
      setContactConsent(false);
      if (r.status !== "ineligible") { saveSeatCache({ status: r.status, no: r.seatNo }); trackSurvey("seat_reserved", { status: r.status, ...draft.utm }); }
      qc.setQueryData(["founding-seat", uid], r.status === "ineligible" ? null : r);
      void qc.invalidateQueries({ queryKey: ["founding-seats-left"] });
    },
  });

  const seat = seatQ.data ?? null;
  const ineligible = staffQ.data === true || reserve.data?.status === "ineligible";
  const ready = !!uid && seatQ.isSuccess && staffQ.isSuccess;

  // Keep the small on-device note in step with the account.
  useEffect(() => {
    if (!ready) return;
    if (seat) saveSeatCache({ status: seat.status === "waitlist" ? "waitlist" : "reserved", no: seat.seatNo }); else clearSeatCache();
  }, [ready, seat]);

  // Consent was ticked on the sign-up screen a moment ago: reserve straight away.
  useEffect(() => {
    if (!ready || seat || ineligible || autoTried.current || !hasContactConsent()) return;
    autoTried.current = true;
    reserve.mutate();
  }, [ready, seat, ineligible, reserve]);

  const married = draft.done?.path === "m" || (!draft.done && draft.a["4"] === "نعم");
  const surveyDone = !!draft.done;
  const wa = `https://wa.me/?text=${encodeURIComponent(tx(FOUNDER_TEXT.shareText, { n }) + SURVEY_SETTINGS.shareUrl)}`;
  const first = nameQ.data ?? "";

  const submitConsent = () => {
    if (!agreed) { setNeedConsent(true); return; }
    setNeedConsent(false); reserve.mutate();
  };

  let body: JSX.Element;
  if (authLoading || (uid && !ready && !seatQ.isError && !staffQ.isError) || reserve.isPending) {
    body = <><span className="sv-kick">{tx(FOUNDER_TEXT.badge)}</span><p className="sv-m2" role="status">{tx(FOUNDER_TEXT.loading)}</p></>;
  } else if (!uid) {
    body = <>
      <span className="sv-kick">{tx(FOUNDER_TEXT.badgeSeats, { n })}</span>
      <h1>{tx(FOUNDER_TEXT.offerTitle, { n })}</h1>
      <p className="sv-m2">{tx(FOUNDER_TEXT.offerLead)}</p>
      <div className="sv-hcta">
        <Link className="sv-btn sv-cr sv-big" to={AUTH_PATH}>{tx(FOUNDER_TEXT.join)}<Arrow /></Link>
        <span className="sv-hsub">{tx(FOUNDER_TEXT.firstOnly, { n })}</span>
        <Link className="sv-cue" to={AUTH_PATH}>{tx(FOUNDER_TEXT.haveAccount)}</Link>
      </div>
      <Countdown />
    </>;
  } else if (seatQ.isError || staffQ.isError || reserve.isError) {
    body = <>
      <span className="sv-kick">{tx(FOUNDER_TEXT.badge)}</span>
      <p className="sv-note" role="alert">{tx(FOUNDER_TEXT.failed)}</p>
      <div className="sv-hgo"><button className="sv-btn sv-cr" type="button" onClick={() => { reserve.reset(); void seatQ.refetch(); void staffQ.refetch(); }}>{tx(FOUNDER_TEXT.retry)}</button></div>
    </>;
  } else if (ineligible) {
    body = <>
      <span className="sv-kick">{tx(FOUNDER_TEXT.badge)}</span>
      <p className="sv-note">{tx(FOUNDER_TEXT.ineligible)}</p>
      <Countdown />
    </>;
  } else if (seat) {
    body = <>
      <span className="sv-kick">{tx(FOUNDER_TEXT.badge)}</span>
      <h1>{tx(FOUNDER_TEXT.welcome)}{first ? ` ${first}` : ""}</h1>
      {seat.status === "waitlist" || seat.seatNo == null
        ? <p className="sv-note">{tx(FOUNDER_TEXT.waitlist)}</p>
        : <>
          <p className="sv-m2">{tx(FOUNDER_TEXT.seatBody, { n })}</p>
          <div className="sv-no" data-testid="seat-number">{String(seat.seatNo).padStart(4, "0")}</div>
          <span className="sv-of">{tx(FOUNDER_TEXT.seatOf, { n })}</span>
        </>}
      {married && <p className="sv-note">{tx(FOUNDER_TEXT.gift)}</p>}
      <Countdown />
      <Socials title={SURVEY_TEXT.followSeat} />
      {!surveyDone && <div className="sv-hgo"><Link className="sv-btn sv-cr" to="/survey">{tx(FOUNDER_TEXT.continueSurvey)}<Arrow /></Link></div>}
      <div className="sv-hgo">
        <a className={`sv-btn ${surveyDone ? "sv-cr" : "sv-ghc"}`} href={wa} target="_blank" rel="noopener noreferrer" onClick={() => trackSurvey("survey_share", { ch: "whatsapp" })}>{tx(married ? FOUNDER_TEXT.shareGift : FOUNDER_TEXT.shareSurvey)}</a>
        <Link className="sv-btn sv-ghc" to="/dashboard">{tx(FOUNDER_TEXT.account)}</Link>
      </div>
    </>;
  } else {
    body = <>
      <span className="sv-kick">{tx(FOUNDER_TEXT.badgeSeats, { n })}</span>
      <h1>{tx(FOUNDER_TEXT.offerTitle, { n })}</h1>
      <div className="sv-box">
        <div className="sv-seal" aria-hidden="true"><svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="46" /><circle cx="48" cy="48" r="40" opacity=".35" /></svg><i /></div>
        <h2>{tx(FOUNDER_TEXT.reserveCta)}</h2>
        <p className="sv-fine" style={{ marginTop: 6 }}>{tx(FOUNDER_TEXT.helper, { n })}</p>
        <label className="sv-ok">
          <input type="checkbox" checked={agreed} onChange={e => { setAgreed(e.target.checked); if (e.target.checked) setNeedConsent(false); }} aria-describedby={needConsent ? "seat-consent-msg" : undefined} />
          <span>{tx(FOUNDER_TEXT.consentBefore)}<Link to={SURVEY_SETTINGS.privacyPath} target="_blank" rel="noopener">{tx(FOUNDER_TEXT.consentLink)}</Link>{tx(FOUNDER_TEXT.consentAfter)}</span>
        </label>
        {needConsent && <span className="sv-msg" id="seat-consent-msg" role="alert">{tx(FOUNDER_TEXT.consentNeeded)}</span>}
        <button className="sv-btn" type="button" onClick={submitConsent}>{tx(FOUNDER_TEXT.reserveCta)}<Arrow /></button>
      </div>
    </>;
  }

  return (
    <div className="svy" dir={dir} lang={ar ? "ar" : "en"}>
      <SEO title={tx(SURVEY_TEXT.pageTitle)} description={tx(SURVEY_TEXT.pageDesc)} canonical="/survey" image={`https://tklh.sa${ogImage.url}`} noindex />
      <main><StageHero>{body}</StageHero></main>
    </div>
  );
};

export default SurveySeat;
