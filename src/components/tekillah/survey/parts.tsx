import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SURVEY_SETTINGS, STEP_ICONS, type IconKey, type Tx } from "@/design/survey";
import { FOUNDER_TEXT, visiblePerks } from "@/design/founders";
import { daysToLaunch } from "@/lib/survey/logic";
import { trackSurvey } from "@/lib/survey/track";
import stageWide from "@/assets/survey-stage-wide.webp.asset.json";
import stageTall from "@/assets/survey-stage-tall.webp.asset.json";
import "@/styles/survey.css";

export const SURVEY_TEXT = {
  title: ["استبيان تجارب وتوقعات الزواج", "Survey of wedding experiences and expectations"],
  pageTitle: ["استبيان تِكله", "TKLH survey"],
  pageDesc: ["استبيان تجارب وتوقعات الزواج من تِكله. أقل من 5 دقايق.", "TKLH's survey of wedding experiences and expectations. Under 5 minutes."],
  brand: ["تِكله", "TKLH"],
  privacy: ["سياسة الخصوصية", "Privacy policy"],
  rights: ["© 2026 تِكله، الرياض", "© 2026 TKLH, Riyadh"],
  launched: ["أطلقنا", "We have launched"],
  today: ["نطلق اليوم", "We launch today"],
  launchOn: ["نطلق {date}", "We launch on {date}"],
  timer: ["الوقت الباقي على الإطلاق", "Time left until launch"],
  follow: ["تابعنا عشان يوصلك الإطلاق أول", "Follow us to hear about the launch first"],
  followSeat: ["تابعنا لين نطلق", "Follow us until we launch"],
  accounts: ["حساباتنا", "Our accounts"],
} satisfies Record<string, Tx>;

/** Picks the text for the active language and fills `{name}` placeholders. */
export const useTx = () => {
  const { i18n } = useTranslation();
  const ar = (i18n.language ?? "ar").startsWith("ar");
  const tx = (t: Tx, vars?: Record<string, string | number>) => {
    let s = ar ? t[0] : t[1];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
  return { tx, ar, dir: (ar ? "rtl" : "ltr") as "rtl" | "ltr" };
};

export const Arrow = () => <svg className="sv-arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>;

export const LineIcon = ({ name }: { name: IconKey }) => (
  <div className="sv-ic" aria-hidden="true"><svg viewBox="0 0 48 48" dangerouslySetInnerHTML={{ __html: STEP_ICONS[name] }} /></div>
);

/** The still stage photo: wide on desktop, tall on phones. Loaded with the page, never animated. */
export const StageImage = () => (
  <picture className="sv-stage-img">
    <source media="(max-width: 760px)" srcSet={stageTall.url} width={900} height={1125} />
    <img src={stageWide.url} width={1800} height={1104} alt="" decoding="async" {...{ fetchpriority: "high" }} />
  </picture>
);

const useNow = (ms: number) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(id); }, [ms]);
  return now;
};

const daysLabel = (d: number, ar: boolean, long: boolean) => {
  if (!ar) return `${d} ${d === 1 ? "day" : "days"}${long ? " to launch" : " left"}`;
  const n = d === 1 ? "يوم" : d === 2 ? "يومين" : `${d} ${d <= 10 ? "أيام" : "يوم"}`;
  return `${long ? "باقي على الإطلاق" : "باقي"} ${n}`;
};

export const SurveyBar = ({ hasSeat, onJoin, onHome }: { hasSeat: boolean; onJoin: () => void; onHome?: () => void }) => {
  const { tx, ar } = useTx();
  const d = daysToLaunch(SURVEY_SETTINGS.launchAt, useNow(60_000));
  const fixed = d < 0 ? tx(SURVEY_TEXT.launched) : d === 0 ? tx(SURVEY_TEXT.today) : null;
  return (
    <header className="sv-bar sv-wrap">
      <Link to="/survey" className="sv-logo-link" aria-label={tx(SURVEY_TEXT.brand)} onClick={onHome}><i className="sv-logo" /></Link>
      <button className="sv-chip" type="button" onClick={onJoin}>
        {fixed ? <span>{fixed}</span> : <><span className="sv-wide-only">{daysLabel(d, ar, true)}</span><span className="sv-narrow-only">{daysLabel(d, ar, false)}</span></>}
        <span className="sv-j">{tx(hasSeat ? FOUNDER_TEXT.reserved : FOUNDER_TEXT.join)}<Arrow /></span>
      </button>
    </header>
  );
};

export const SurveyFooter = () => {
  const { tx } = useTx();
  return (
    <footer className="sv-foot">
      <span>{tx(SURVEY_TEXT.rights)}</span>
      <Link to={SURVEY_SETTINGS.privacyPath}>{tx(SURVEY_TEXT.privacy)}</Link>
    </footer>
  );
};

const UNITS: Tx[] = [["يوم", "Days"], ["ساعة", "Hours"], ["دقيقة", "Minutes"], ["ثانية", "Seconds"]];
export const Countdown = () => {
  const { tx, ar } = useTx();
  const launch = new Date(SURVEY_SETTINGS.launchAt).getTime();
  const s = Math.max(0, Math.floor((launch - useNow(1000)) / 1000));
  const v = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
  let date = "";
  try { date = new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Riyadh" }).format(new Date(launch)); } catch { /* older browsers */ }
  return (
    <>
      <div className="sv-cd" role="timer" aria-label={tx(SURVEY_TEXT.timer)}>
        {UNITS.map((u, i) => { const t = String(v[i]).padStart(2, "0"); return <div className="u" key={u[1]}><b key={t}>{t}</b><span>{tx(u)}</span></div>; })}
      </div>
      {date && <p className="sv-when">{tx(SURVEY_TEXT.launchOn, { date })}</p>}
    </>
  );
};

const SOCIAL_ICONS: Record<string, string> = {
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.7 2.3 4.4 5 4.6"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".7" fill="currentColor" stroke="none"/>',
  snapchat: '<path d="M12 3.5c-2.9 0-4.8 2.1-4.8 5v2.2l-1.7.6c.3.8 1.2 1 1.8 1.2-.6 1.5-1.9 2.7-3.4 3.2.5.8 1.7.9 2.5 1.1.2.6.2 1.1.6 1.3.7.2 1.5-.3 2.5.1.9.4 1.5 1.5 2.5 1.5s1.6-1.1 2.5-1.5c1-.4 1.8.1 2.5-.1.4-.2.4-.7.6-1.3.8-.2 2-.3 2.5-1.1-1.5-.5-2.8-1.7-3.4-3.2.6-.2 1.5-.4 1.8-1.2l-1.7-.6V8.5c0-2.9-1.9-5-4.8-5z"/>',
  x: '<path d="M4.5 4h4l11 16h-4z"/><path d="M19.5 4l-6.3 7.2M4.5 20l6.3-7.2"/>',
};
/** Social row. Accounts with an empty link are hidden; with none set, the whole row is hidden. */
export const Socials = ({ title }: { title: Tx }) => {
  const { tx } = useTx();
  const list = SURVEY_SETTINGS.social.filter(s => /^https:\/\//.test(s.url));
  if (!list.length) return null;
  return (
    <div className="sv-hsoc-w">
      <span className="sv-hsl">{tx(title)}</span>
      <div className="sv-hsoc" role="group" aria-label={tx(SURVEY_TEXT.accounts)}>
        {list.map(s => (
          <a key={s.key} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={tx(s.name)} onClick={() => trackSurvey("social_click", { net: s.key })}>
            <i><svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SOCIAL_ICONS[s.key] }} /></i>
            <span>{tx(s.name)}</span>
            {s.handle && <span className="h">@{s.handle}</span>}
          </a>
        ))}
      </div>
    </div>
  );
};

/** A full page on the stage: the logo on top, the content centred over the curtain. */
export const StageHero = ({ children }: { children: ReactNode }) => {
  const { tx } = useTx();
  return (
    <section className="sv-hero sv-on-dark">
      <StageImage />
      <Link to="/survey" className="sv-hl" aria-label={tx(SURVEY_TEXT.brand)}><i /></Link>
      <div className="sv-hin">{children}</div>
    </section>
  );
};

/** The founding-member offer block under the thanks page. */
export const FounderOffer = ({ hasSeat, married, seatsLeft, onJoin }: { hasSeat: boolean; married: boolean; seatsLeft: number | null; onJoin: () => void }) => {
  const { tx } = useTx();
  const n = SURVEY_SETTINGS.seats;
  const showLeft = seatsLeft != null && seatsLeft > 0 && n - seatsLeft >= SURVEY_SETTINGS.publicCounterFrom;
  if (hasSeat) return (
    <section className="sv-found" id="found">
      <div className="sv-found-top"><span className="sv-badge">{tx(FOUNDER_TEXT.badge)}</span><h2>{tx(FOUNDER_TEXT.reservedTitle)}</h2><p className="sv-lead">{tx(FOUNDER_TEXT.reservedLead)}</p></div>
      <div className="sv-found-cta"><button className="sv-btn" type="button" onClick={onJoin}>{tx(FOUNDER_TEXT.seeMembershipShort)}</button></div>
    </section>
  );
  return (
    <section className="sv-found" id="found">
      <div className="sv-found-top"><span className="sv-badge">{tx(FOUNDER_TEXT.badgeSeats, { n })}</span><h2>{tx(FOUNDER_TEXT.offerTitle, { n })}</h2><p className="sv-lead">{tx(FOUNDER_TEXT.offerLead)}</p></div>
      <ul className="sv-pk">
        {visiblePerks().map(p => (
          <li key={p.id}><i><svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: p.icon }} /></i><div><b>{tx(p.title)}</b><small>{tx(p.body)}</small></div></li>
        ))}
      </ul>
      {married && <p className="sv-gift">{tx(FOUNDER_TEXT.gift)}</p>}
      <div className="sv-found-cta">
        <button className="sv-btn" type="button" onClick={onJoin}>{tx(FOUNDER_TEXT.reserveCta)}<Arrow /></button>
        <button className="sv-alt" type="button" onClick={onJoin}>{tx(FOUNDER_TEXT.haveAccount)}</button>
        <p className="sv-fine">{tx(FOUNDER_TEXT.limited, { n })}</p>
        {showLeft && <p className="sv-fine">{tx(FOUNDER_TEXT.left, { left: seatsLeft, n })}</p>}
      </div>
    </section>
  );
};
