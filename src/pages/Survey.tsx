import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/hooks/useAuth";
import { OTHER, OTHER_LABEL, Q, SEC, SURVEY_SETTINGS, TOTAL_STEPS, YEAR_FROM, YEAR_TO, type Tx } from "@/design/survey";
import { FOUNDER_TEXT } from "@/design/founders";
import { buildPayload, cityName, firstName, isShown, minutesLeft, missingRequired, questionTitle, readUtm, stepQuestions, surveyPath, visibleSteps, type Answers } from "@/lib/survey/logic";
import { getSessionName, loadDraft, loadSeatCache, saveDraft, setSessionName, type SurveyDraft } from "@/lib/survey/session";
import { fetchMySeat, fetchSeatsLeft, submitSurveyResponse } from "@/lib/survey/api";
import { trackSurvey } from "@/lib/survey/track";
import { Arrow, Countdown, FounderOffer, LineIcon, Socials, StageHero, StageImage, SurveyBar, SurveyFooter, SURVEY_TEXT, useTx } from "@/components/tekillah/survey/parts";
import ogImage from "@/assets/survey-og.png.asset.json";

const T = {
  h1a: ["استبيان تجارب", "Survey of wedding"],
  h1b: ["وتوقعات الزواج", "experiences and expectations"],
  about1: ["يهدف هذا الاستبيان إلى فهم تجارب واحتياجات الأفراد في التخطيط لحفلات الزواج وتجهيزاتها، والتعرف على أبرز التحديات والخدمات المطلوبة.", "This survey aims to understand people's experiences and needs in planning and preparing weddings, and to learn the main challenges and the services they need."],
  about2: ["الاستبيان سريع، وتُستخدم الإجابات لأغراض البحث والتطوير لنبني أفضل تجربة في قطاع الزواجات.", "The survey is quick. Answers are used for research and development, so we can build the best experience in the wedding sector."],
  sign: ["بالمختصر، حنا لك تِكله.", "In short: we are here for you. TKLH."],
  start: ["ابدأ الاستبيان", "Start the survey"],
  resume: ["كمّل من وين وقفت", "Continue where you stopped"],
  dur: ["أقل من 5 دقايق تقريبًا", "About 5 minutes or less"],
  back: ["رجوع", "Back"],
  next: ["التالي", "Next"],
  send: ["أرسل إجاباتي", "Send my answers"],
  sending: ["نرسل إجاباتك", "Sending your answers"],
  required: ["هذا السؤال مطلوب", "This question is required"],
  optional: ["(اختياري)", "(optional)"],
  multi: ["تقدر تختار أكثر من جواب", "You can choose more than one answer"],
  otherPh: ["اكتب جوابك", "Write your answer"],
  scaleLow: ["1 سيئة", "1 Poor"],
  scaleHigh: ["10 ممتازة", "10 Excellent"],
  step: ["الخطوة {x} من {n} · باقي تقريبًا {left}", "Step {x} of {n} · about {left} left"],
  sendFailed: ["ما قدرنا نرسل إجاباتك. تأكد من الاتصال وجرّب مرة ثانية.", "We could not send your answers. Check your connection and try again."],
  got: ["وصلنا رأيك", "We got your opinion"],
  thanks: ["شكرًا لك", "Thank you"],
  thanksName: ["شكرًا {name}", "Thank you, {name}"],
  thanksBody: ["رأيك بيساعدنا نبني تجربة زواج أسهل وأسرع للجميع. وباقي على إطلاق تِكله:", "Your opinion helps us build an easier, faster wedding experience for everyone. Time left until TKLH launches:"],
} satisfies Record<string, Tx>;

const leftLabel = (m: number, ar: boolean) => (ar ? (m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : `${m} دقايق`) : `${m} ${m === 1 ? "minute" : "minutes"}`);
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type View = "start" | "quiz" | "done";

const Survey = () => {
  const { tx, ar, dir } = useTx();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [draft, setDraft] = useState<SurveyDraft>(() => {
    const d = loadDraft();
    const utm = readUtm(window.location.search);
    return Object.keys(utm).length ? { ...d, utm } : d;
  });
  const [name, setName] = useState(() => getSessionName());
  const [view, setView] = useState<View>(() => (draft.done ? "done" : "start"));
  const [miss, setMiss] = useState<number[]>([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);
  const coverRef = useRef<HTMLHeadingElement>(null);
  const offerSeen = useRef(false);

  // The name answers question 1 but is kept in memory only.
  const answers: Answers = useMemo(() => ({ ...draft.a, "1": name }), [draft.a, name]);
  const steps = useMemo(() => visibleSteps(answers), [answers]);
  const si = Math.min(draft.si, steps.length - 1);
  const step = steps[si];
  const sec = SEC[step.s];
  const firstOfSection = si === 0 || steps[si - 1].s !== step.s;
  const path = surveyPath(answers);
  const isLast = si === steps.length - 1 && !!path;

  useEffect(() => { saveDraft(draft); }, [draft]);
  useEffect(() => { setSessionName(name); }, [name]);

  const { data: mySeat } = useQuery({ queryKey: ["founding-seat", user?.id], queryFn: () => fetchMySeat(user!.id), enabled: !!user });
  const { data: seatsLeft } = useQuery({ queryKey: ["founding-seats-left"], queryFn: fetchSeatsLeft, enabled: view === "done", staleTime: 60_000 });
  const hasSeat = user ? !!mySeat : !!loadSeatCache();

  useEffect(() => {
    if (view === "done" && !offerSeen.current) { offerSeen.current = true; trackSurvey("seat_offer_view"); }
  }, [view]);

  const toTop = () => window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
  const goStep = (n: number) => {
    setMiss([]); setSendError(false);
    setDraft(d => ({ ...d, si: n }));
    toTop();
    window.setTimeout(() => coverRef.current?.focus({ preventScroll: true }), 60);
  };
  const setAnswer = (key: string, value: string | string[]) => {
    if (key === "1") setName(value as string);
    else setDraft(d => ({ ...d, a: { ...d.a, [key]: value } }));
    setMiss(m => m.filter(n => String(n) !== key.replace("o", "")));
  };

  const start = () => {
    setDraft(d => ({ ...d, si: 0, t0: d.t0 ?? Date.now() }));
    setView("quiz"); toTop();
    trackSurvey("survey_start", draft.utm);
  };
  const join = () => { setSessionName(firstName(answers)); navigate(user ? "/survey/seat" : "/auth?redirect=/survey/seat"); };

  const next = async () => {
    const missing = missingRequired(step, answers);
    if (missing.length) {
      setMiss(missing);
      const el = document.getElementById(`svy-q${missing[0]}`);
      el?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      window.setTimeout(() => (el?.querySelector("button, input, select, textarea") as HTMLElement | null)?.focus({ preventScroll: true }), 350);
      return;
    }
    if (!isLast) { goStep(si + 1); trackSurvey("survey_step", { step: si + 2 }); return; }
    const payload = buildPayload(answers);
    if (!payload || sending) return;
    setSending(true); setSendError(false);
    try {
      const id = crypto.randomUUID();
      await submitSurveyResponse({ id, path: payload.path, answers: payload.answers, name: payload.name, utm: draft.utm, durationS: draft.t0 ? Math.min(86400, Math.round((Date.now() - draft.t0) / 1000)) : null, clientId: draft.cid });
      setDraft(d => ({ a: {}, si: 0, cid: d.cid, utm: d.utm, done: { id, path: payload.path } }));
      trackSurvey("survey_complete", { path: payload.path, ...draft.utm });
      setView("done"); window.scrollTo({ top: 0 });
    } catch { setSendError(true); } finally { setSending(false); }
  };
  const back = () => { if (si > 0) goStep(si - 1); else { setView("start"); window.scrollTo({ top: 0 }); } };

  const fn = firstName(answers);
  const married = (draft.done?.path ?? path) === "m";

  const renderQuestion = (n: number, index: number) => {
    const q = Q[n], key = String(n), v = answers[key];
    const bad = miss.includes(n);
    const hid = `svy-qh${n}`;
    const sel = Array.isArray(v) ? v : v ? [v] : [];
    const multi = q.k === "multi";
    const city = q.city ? cityName(q.city, answers) : null;
    const optLabel = (o: Tx) => (city ? (ar ? `${o[0]} ${city[0]}` : `${o[1]} ${city[1]}`) : tx(o));
    const pick = (val: string) => {
      if (multi) { const s = new Set(sel); if (s.has(val)) s.delete(val); else s.add(val); setAnswer(key, [...s]); }
      else setAnswer(key, val);
    };
    const chip = (val: string, label: string) => (
      <button key={val} type="button" className="sv-c" role={multi ? "checkbox" : "radio"} aria-checked={sel.includes(val)} onClick={() => pick(val)}>{label}</button>
    );
    return (
      <div className={`sv-q${bad ? " miss" : ""}`} id={`svy-q${n}`} key={n}>
        <h3 id={hid}><span className="n" aria-hidden="true">{index + 1}</span><span>{tx(questionTitle(n, answers))}{!q.req && <> <em>{tx(T.optional)}</em></>}</span></h3>
        {q.hint && <span className="sv-hint">{tx(q.hint)}</span>}
        {multi && <span className="sv-hint">{tx(T.multi)}</span>}
        <div className="sv-body">
          {(q.k === "one" || multi) && <>
            <div className="sv-chips" role={multi ? "group" : "radiogroup"} aria-labelledby={hid}>
              {q.o!.map(o => chip(o[0], optLabel(o)))}
              {q.oth && chip(OTHER, tx(OTHER_LABEL))}
            </div>
            {q.oth && sel.includes(OTHER) && <input className="sv-in sv-oth" type="text" maxLength={80} placeholder={tx(T.otherPh)} aria-label={tx(OTHER_LABEL)} value={String(answers[`${n}o`] ?? "")} onChange={e => setAnswer(`${n}o`, e.target.value)} autoFocus />}
          </>}
          {q.k === "scale" && <>
            <div className="sv-chips scale" role="radiogroup" aria-labelledby={hid}>{Array.from({ length: 10 }, (_, i) => chip(String(i + 1), String(i + 1)))}</div>
            <div className="sv-ends"><span>{tx(T.scaleLow)}</span><span>{tx(T.scaleHigh)}</span></div>
          </>}
          {q.k === "year" && <div className="sv-selw"><select className="sv-in sv-sel" aria-labelledby={hid} value={String(v ?? "")} onChange={e => setAnswer(key, e.target.value)}>
            <option value="" disabled>{tx(q.ph!)}</option>
            {Array.from({ length: YEAR_FROM - YEAR_TO + 1 }, (_, i) => YEAR_FROM - i).map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select></div>}
          {q.k === "pick" && <div className="sv-selw wide"><select className="sv-in sv-sel" aria-labelledby={hid} value={String(v ?? "")} onChange={e => setAnswer(key, e.target.value)}>
            <option value="" disabled>{tx(q.ph!)}</option>
            {q.o!.map(o => <option key={o[0]} value={o[0]}>{tx(o)}</option>)}
          </select></div>}
          {q.k === "para" && <textarea className="sv-in" maxLength={500} aria-labelledby={hid} value={String(v ?? "")} onChange={e => setAnswer(key, e.target.value)} />}
          {q.k === "text" && <input className="sv-in" type="text" maxLength={60} placeholder={q.ph ? tx(q.ph) : undefined} aria-labelledby={hid} autoComplete={n === 1 ? "given-name" : "off"} value={String(v ?? "")} onChange={e => setAnswer(key, e.target.value)} />}
        </div>
        {bad && <span className="sv-msg" role="alert">{tx(T.required)}</span>}
      </div>
    );
  };

  return (
    <div className="svy" dir={dir} lang={ar ? "ar" : "en"}>
      <SEO title={tx(SURVEY_TEXT.pageTitle)} description={tx(SURVEY_TEXT.pageDesc)} canonical="/survey" image={`https://tklh.sa${ogImage.url}`} />
      {view !== "done" && <SurveyBar hasSeat={hasSeat} onJoin={join} onHome={() => { if (view === "quiz") { setView("start"); window.scrollTo({ top: 0 }); } }} />}

      {view === "start" && (
        <main className="sv-wrap">
          <section className="sv-stage sv-on-dark" aria-labelledby="svy-h1">
            <StageImage />
            <div className="sv-sin">
              <h1 id="svy-h1">{tx(T.h1a)}<br />{tx(T.h1b)}</h1>
              <div className="sv-about"><p>{tx(T.about1)}</p><p>{tx(T.about2)}</p></div>
              <p className="sv-sign">{tx(T.sign)}</p>
              <div className="sv-go">
                <button className="sv-btn sv-cr" type="button" onClick={start}>{tx(draft.a["2"] ? T.resume : T.start)}<Arrow /></button>
                <small className="sv-dur"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>{tx(T.dur)}</small>
              </div>
            </div>
          </section>
        </main>
      )}

      {view === "quiz" && (
        <>
          <main className="sv-col">
            <div className="sv-pin">
              <div className="sv-pin-t">
                <b>{tx(SURVEY_TEXT.title)}</b>
                <span className="sv-sec">{tx(sec.t)}</span>
                <span className="sv-left">{tx(T.step, { x: si + 1, n: TOTAL_STEPS, left: leftLabel(minutesLeft(si), ar) })}</span>
              </div>
              {!firstOfSection && <p className="sv-sd">{tx(sec.d)}</p>}
              <div className="sv-seg" aria-hidden="true">{Array.from({ length: TOTAL_STEPS }, (_, i) => <i key={i} className={i < si ? "on" : i === si ? "now" : ""} />)}</div>
            </div>
            <div className="sv-card">
              <div className={`sv-cover${firstOfSection ? "" : " small"}`} key={`c${si}-${step.s}`}>
                <LineIcon name={step.ic} />
                <div><h2 ref={coverRef} tabIndex={-1}>{tx(sec.t)}</h2>{firstOfSection && <p>{tx(sec.d)}</p>}</div>
              </div>
              <form className="sv-qs" noValidate onSubmit={e => { e.preventDefault(); void next(); }} key={`s${si}-${step.s}`}>
                {stepQuestions(step, answers).filter(n => isShown(n, answers)).map(renderQuestion)}
              </form>
            </div>
          </main>
          <nav className="sv-nav" aria-label={tx(SURVEY_TEXT.title)}>
            <div className="sv-nav-in">
              {sendError && <p className="sv-nav-err" role="alert">{tx(T.sendFailed)}</p>}
              <div className="sv-col">
                <button className="sv-btn sv-gh" type="button" onClick={back}>{tx(T.back)}</button>
                <button className="sv-btn" type="button" onClick={() => void next()} disabled={sending}>{tx(sending ? T.sending : isLast ? T.send : T.next)}<Arrow /></button>
              </div>
            </div>
          </nav>
        </>
      )}

      {view === "done" && (
        <main>
          <StageHero>
            <span className="sv-kick">{tx(T.got)}</span>
            <h1>{fn ? tx(T.thanksName, { name: fn }) : tx(T.thanks)}</h1>
            <p className="sv-m2">{tx(T.thanksBody)}</p>
            <Countdown />
            <Socials title={SURVEY_TEXT.follow} />
            <div className="sv-hcta">
              <button className="sv-btn sv-cr sv-big" type="button" onClick={join}>{tx(hasSeat ? FOUNDER_TEXT.seeMembership : FOUNDER_TEXT.join)}<Arrow /></button>
              {!hasSeat && <span className="sv-hsub">{tx(FOUNDER_TEXT.firstOnly, { n: SURVEY_SETTINGS.seats })}</span>}
              <button className="sv-cue" type="button" onClick={() => document.getElementById("found")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth" })}>
                {tx(FOUNDER_TEXT.seeBenefits)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </div>
          </StageHero>
          <div className="sv-thx sv-col"><FounderOffer hasSeat={hasSeat} married={married} seatsLeft={seatsLeft ?? null} onJoin={join} /></div>
        </main>
      )}

      {view !== "quiz" && <SurveyFooter />}
    </div>
  );
};

export default Survey;
