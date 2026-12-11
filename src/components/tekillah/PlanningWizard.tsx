import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ArrowLeft, ArrowRight, Store, X } from "lucide-react";
import { vendorsService } from "@/domain";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { StepEventDetails } from "./wizard/StepEventDetails";
import { StepJourneyServices } from "./wizard/StepJourneyServices";
import {
  StepVisionPaths,
  type VisionPath,
  type VisionBlocks,
  type VisionBlockGroup,
} from "./wizard/StepVisionPaths";
import type { VisionRef } from "./wizard/VisionReferences";
import { EngineOverlay } from "./wizard/EngineOverlay";
import { StepPackage } from "./wizard/StepPackage";
import { catalogServices, needsInterestForm } from "./wizard/catalogServices";
import { usePackage } from "./packages/PackageContext";
import { quickUnderstanding, enhanceUnderstanding } from "@/lib/matching/client";
import { emptyE, parseText, type Engine } from "@/lib/matching/understanding";
import type { Service, EventDetails } from "@/lib/tklhPackages";
import { PlannerTicket, PlannerTicketBar, type TicketData } from "./planner/PlannerTicket";
import { PLANNER, PT } from "@/design/planner";
import { bandsOf, clampGuests, extraAsks, guestCap, profileOf, usesPriceFile, type Details } from "@/lib/planner/occasion";
import { StepOccasionResult } from "./wizard/StepOccasionResult";
import { DECOR_KEYS, type DecorMode } from "./planner/DecorAsk";
import { num } from "@/lib/tklhPackages";
import "@/styles/planner.css";
import "@/styles/planner-extra.css";
import {
  CATEGORIES, EVENT_TYPES, OTHER_SERVICE, type EventTypeKey,
} from "./wizard/journeyData";
import { SAUDI_CITIES } from "./vendor/saudiPlaces";
import { fmtDate } from "@/i18n/format";
import { useSearchParams } from "react-router-dom";

const VENDOR_CATEGORY_TO_SERVICE: Record<string, string> = {
  hall: "hall", catering: "hospitality", photography: "photography",
  decor: "decor", cars: "cars", dj: "audio",
};

/**
 * Tklh planning journey — 4 steps, one single destination.
 * details → services → vision → catalog package.
 * The first three steps preserve the existing content.
 */
export const PlanningWizard = () => {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");

  const [step, setStep] = useState(0);
  const [matching, setMatching] = useState(false);
  const { applyEngine } = usePackage();
  const engineAbort = useRef<AbortController | null>(null);
  const engineSerial = useRef(0);
  const quickRef = useRef<Engine | null>(null);
  const quickReady = useRef<Promise<Engine> | null>(null);
  const engineEvent = useRef<EventDetails | null>(null);
  const engineServices = useRef<Service[]>([]);
  const engineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { engineSerial.current++; engineAbort.current?.abort(); if (engineTimer.current) clearTimeout(engineTimer.current); }, []);

  // Step 1
  const [eventType, setEventType] = useState<EventTypeKey | "">("");
  const [customEventName, setCustomEventName] = useState("");
  const [city, setCity] = useState("");
  const [date, setDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [flexibleDate, setFlexibleDate] = useState(false);
  const [guests, setGuests] = useState(0);
  const [menGuests, setMenGuests] = useState(0);
  const [womenGuests, setWomenGuests] = useState(0);
  const [splitGuests, setSplitGuests] = useState(false);
  const totalGuests = splitGuests ? menGuests + womenGuests : guests;
  // Budget (optional): "" = not set, "exact" = a typed number, otherwise one of the site's own bands.
  const [budgetBand, setBudgetBand] = useState("");
  const [budget, setBudget] = useState(0);
  const band = bandsOf(eventType).find((b) => b.key === budgetBand);
  const budgetCeiling = budgetBand === "exact" ? (budget || null) : (band?.max ?? null);
  // The occasion's optional details block (step 1).
  const [details, setDetails] = useState<Details>({});

  

  // Step 2 — a visit from a provider's public page (?vendorId=&category=)
  // pre-selects that provider's service and carries the provider through.
  const [searchParams] = useSearchParams();
  const [pinnedVendorId, setPinnedVendorId] = useState(searchParams.get("vendorId") ?? "");
  const [pinnedVendorName, setPinnedVendorName] = useState("");
  const preferredVendorId = pinnedVendorId;
  const [selected, setSelected] = useState<string[]>(() => {
    const k = VENDOR_CATEGORY_TO_SERVICE[searchParams.get("category") ?? ""];
    return k ? [k] : [];
  });
  const toggleService = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  // R9 «خدمة أخرى»: the customer's own words; it travels only inside the saved request details.
  const [otherService, setOtherService] = useState("");
  const otherText = selected.includes(OTHER_SERVICE) ? otherService.trim() : "";

  // Name of the provider the visitor arrived with, shown as a pinned badge.
  useEffect(() => {
    if (!pinnedVendorId) { setPinnedVendorName(""); return; }
    let alive = true;
    (async () => {
      const { data } = await vendorsService.getPublicVendorPage(pinnedVendorId);
      if (alive) setPinnedVendorName((data as { business_name?: string } | null)?.business_name ?? "");
    })();
    return () => { alive = false; };
  }, [pinnedVendorId]);

  // Step 3
  const [visionPathRaw, setVisionPath] = useState<VisionPath>("team");
  // «أبني اختياراتي بنفسي» stays in the code but is offered only when the owner opens it.
  const visionPath: VisionPath = PLANNER.selfPathOpen ? visionPathRaw : "team";
  const [vision, setVision] = useState("");
  const [blocks, setBlocks] = useState<VisionBlocks>({ venue: null, dinner: null, photo: null, mood: null });
  const setBlock = (g: VisionBlockGroup, v: string | null) =>
    setBlocks((b) => ({ ...b, [g]: v }));
  const [visionRefs, setVisionRefs] = useState<VisionRef[]>([]);
  // R8: how the customer wants the decor, asked at step 3 when a decor service is picked
  const [decorMode, setDecorMode] = useState<DecorMode | "">("");
  const hasDecor = selected.some((key) => DECOR_KEYS.includes(key));

  const formAnchorRef = useRef<HTMLDivElement>(null);
  const scrollFormIntoView = () => {
    const el = formAnchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top >= 80 && rect.top < window.innerHeight * 0.6) return;
    window.scrollTo({ top: window.scrollY + rect.top - 100, behavior: "smooth" });
  };

  const eventDef = EVENT_TYPES.find((e) => e.key === eventType);
  const cityLabel = useMemo(() => {
    const found = SAUDI_CITIES.find((c) => c.en === city);
    return found ? (isAr ? found.ar : found.en) : "";
  }, [city, isAr]);

  const missing = useMemo(() => {
    const miss: string[] = [];
    if (step === 0) {
      if (!eventType) miss.push(isAr ? "نوع المناسبة" : "Event type");
      if (eventType === "other" && !customEventName.trim())
        miss.push(isAr ? "اكتب نوع مناسبتك" : "Type your event type");
      if (!date) miss.push(isAr ? "التاريخ" : "Date");
      if (eventDef?.dateMode === "range" && !endDate) miss.push(isAr ? "تاريخ النهاية" : "End date");
      if (!city) miss.push(isAr ? "المدينة" : "City");
      if (totalGuests <= 0) { const p = profileOf(eventType); miss.push(p.split ? (isAr ? "عدد الضيوف" : "Guest count") : (isAr ? `عدد ${p.glabel[0]}` : `Number of ${p.glabel[1].toLowerCase()}`)); }
    } else if (step === 1) {
      if (selected.length === 0) miss.push(isAr ? "خدمة واحدة على الأقل" : "At least one service");
    }
    return miss;
  }, [step, eventType, customEventName, date, endDate, city, totalGuests, selected, eventDef, isAr]);


  const canProceed = missing.length === 0;
  const nextHint = canProceed
    ? ""
    : (isAr ? "المطلوب: " : "Required: ") + missing.join(isAr ? "، " : ", ");

  const updateWizardEvent = (event: EventDetails) => {
    setDate(event.date); setMenGuests(event.men); setWomenGuests(event.women); setGuests(event.men + event.women); setSplitGuests(true);
    const found = EVENT_TYPES.find(e => e.ar === event.type); if (found) setEventType(found.key);
  };
  // R9, as the model's withBudget: the budget chosen at step 1 is one of the things the package is built on
  // (it shows as a «بنيناها على» chip and the options are picked to fit it); a budget written in the vision wins.
  const withBudget = (E: Engine | null): Engine | null =>
    budgetCeiling ? { ...(E ?? emptyE()), budgetMax: E?.budgetMax ?? budgetCeiling, active: true } : E;
  const finishEngine = (E: Engine | null, serial: number) => {
    if (serial !== engineSerial.current || !engineEvent.current) return;
    engineSerial.current++;
    if (engineTimer.current) clearTimeout(engineTimer.current);
    const event = applyEngine(withBudget(E), engineEvent.current, engineServices.current);
    updateWizardEvent(event); setMatching(false); setStep(3); requestAnimationFrame(scrollFormIntoView);
  };
  const skipEngine = async () => {
    const serial = engineSerial.current;
    engineAbort.current?.abort();
    const quick = quickRef.current;
    finishEngine(quick, serial);
  };
  // R7: every occasion ends at the result page. Only a wedding whose services are all in the price file
  // uses the package engine; any other case shows the same page without prices, so no choice is dropped.
  const interestOnly = !usesPriceFile(eventType) || needsInterestForm(selected);
  const goToFinal = async () => {
    if (interestOnly) { setStep(3); requestAnimationFrame(scrollFormIntoView); return; }
    const services = catalogServices(selected);
    const event: EventDetails = {date, men:splitGuests?menGuests:Math.ceil(guests/2), women:splitGuests?womenGuests:Math.floor(guests/2), type:eventDef?.ar??"زواج"};
    if (visionPath === "self") { applyEngine(withBudget(null),event,services,true);setStep(3);requestAnimationFrame(scrollFormIntoView);return; }
    const chips = Object.entries(blocks).map(([group,value]) => {
      const map: Record<string,string> = {hall:"قاعة",resort:"منتجع",resthouse:"فنادق",lamb_feast:"ذبايحنا",classic:"كلاسيكي",modern:"مودرن بسيط",heritage:"تراثي"};
      return value ? map[value] ?? `${group}: ${value}` : "";
    }).filter(Boolean);
    const image = visionRefs.find(r=>r.kind==="file"&&/\.(png|jpe?g|webp)$/i.test(r.name))?.url;
    if (!vision.trim() && !chips.length && !image) { applyEngine(withBudget(null),event,services);setStep(3);requestAnimationFrame(scrollFormIntoView);return; }
    const serial=++engineSerial.current;engineEvent.current=event;engineServices.current=services;quickRef.current=null;
    const controller=new AbortController();engineAbort.current=controller;setMatching(true);
    const quickUnderstandingFallback = parseText([vision,...chips].filter(Boolean).join("، "));
    quickRef.current=quickUnderstandingFallback;
    quickReady.current=quickUnderstanding([vision,...chips].filter(Boolean).join("، "),image);
    engineTimer.current=setTimeout(()=>{ finishEngine(quickRef.current ?? quickUnderstandingFallback,serial); },25000);
    try {
      const quick=await quickReady.current;quickRef.current=quick;
      if(serial!==engineSerial.current||controller.signal.aborted)return;
      const enhanced=await enhanceUnderstanding(quick,event,chips,controller.signal);finishEngine(enhanced,serial);
    } catch (error) {
      if(serial!==engineSerial.current)return;
      if(!controller.signal.aborted)toast.error(error instanceof Error?error.message:"تعذر المحرك؛ نكمل بالقراءة السريعة.");
      finishEngine(quickRef.current,serial);
    }
  };

  const next = () => {
    if (!canProceed) {
      toast.error(isAr ? "أكمل الحقول المطلوبة عشان نكمل معك" : "Please complete the required fields");
      return;
    }
    if (step === 2) { goToFinal(); return; }
    setStep((s) => Math.min(s + 1, 3));
    requestAnimationFrame(scrollFormIntoView);
  };

  const prev = () => {
    setStep((s) => Math.max(s - 1, 0));
    requestAnimationFrame(scrollFormIntoView);
  };

  // Summary shown above the wax seal on the final screen.
  const summary = useMemo(() => {
    const out: string[] = [];
    if (eventDef) out.push(eventType === "other" && customEventName.trim() ? customEventName.trim() : (isAr ? eventDef.ar : eventDef.en));
    if (date) out.push(endDate ? `${fmtDate(date)} → ${fmtDate(endDate)}` : fmtDate(date));
    if (cityLabel) out.push(cityLabel);
    if (totalGuests > 0) {
      out.push(
        splitGuests
          ? (isAr
              ? `${menGuests} رجال · ${womenGuests} نساء`
              : `${menGuests} men · ${womenGuests} women`)
          : (isAr ? `${totalGuests} ضيف` : `${totalGuests} guests`),
      );
    }
    if (selected.length && eventType) {
      out.push(
        CATEGORIES[eventType as EventTypeKey]
          .filter((c) => selected.includes(c.key))
          .map((c) => (isAr ? c.ar : c.en))
          .join(isAr ? "، " : ", "),
      );
    }
    return out;
  }, [eventDef, customEventName, date, endDate, cityLabel, totalGuests, splitGuests, menGuests, womenGuests, selected, eventType, isAr]);

  const payload = useMemo(
    () => ({
      eventType, customEventName: eventType === "other" ? customEventName.trim() : "",
      city, date, endDate, flexibleDate,
      guests: totalGuests, menGuests: splitGuests ? menGuests : null,
      womenGuests: splitGuests ? womenGuests : null,
      services: selected, visionPath, vision, visionBlocks: blocks,
      ...(band ? { budgetBand: band.key, budgetLabel: band.label[0] } : {}),
      ...(budgetBand === "exact" && budget ? { budget } : {}),
      ...(Object.keys(details).length ? { occasionDetails: details } : {}),
      ...(hasDecor ? { decorMode: decorMode || "pick" } : {}),
      ...(otherText ? { otherService: otherText } : {}),
      visionRefs: visionRefs.map((r) => ({ kind: r.kind, url: r.url, name: r.name, tag: r.tag })),
      language: i18n.language,
      preferredVendorId: preferredVendorId || null,
    }),
    [eventType, customEventName, city, date, endDate, flexibleDate, totalGuests, splitGuests, menGuests, womenGuests, selected, visionPath, vision, blocks, visionRefs, i18n.language, preferredVendorId, band, budgetBand, budget, details, hasDecor, decorMode, otherText],
  );


  const k = isAr ? 0 : 1;
  const PrevIcon = isAr ? ArrowRight : ArrowLeft;
  const NextIcon = isAr ? ArrowLeft : ArrowRight;
  const sarText = isAr ? "ر.س" : "SAR";
  const ticket: TicketData = {
    type: eventType, custom: customEventName, date, end: endDate, range: eventDef?.dateMode === "range", city: cityLabel,
    split: splitGuests, men: menGuests, women: womenGuests, guests,
    budget: budgetBand === "exact" ? (budget ? `${num(budget)} ${sarText}` : "") : band ? band.label[k] : "",
    services: selected, vision, details,
    visionDone: !!(vision.trim() || Object.values(blocks).some(Boolean) || visionRefs.length),
  };
  const goTo = (i: number) => { setStep(i); requestAnimationFrame(scrollFormIntoView); };
  const result = step === 3;

  return (
    <section id="wizard" className="tkj" dir={isAr ? "rtl" : "ltr"}>
      <div className="jx-wrap">
        <header className="jx-intro">
          <span className="kick">{PT.kick[k]}</span>
          <h2>{t("wizard.title")}</h2>
          <p>{PT.lead[k]}</p>
          {pinnedVendorId && (
            <div className="jx-pin">
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>
                {isAr ? "المزوّد المختار: " : "Selected provider: "}
                <b>{pinnedVendorName || (isAr ? "جاري التحميل…" : "Loading…")}</b>
              </span>
              <button type="button" onClick={() => setPinnedVendorId("")} aria-label={isAr ? "إلغاء تثبيت المزوّد" : "Unpin provider"}>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
        </header>

        <EngineOverlay open={matching} hasImage={visionRefs.some(r=>r.kind==="file"&&/\.(png|jpe?g|webp)$/i.test(r.name))} onSkip={() => { void skipEngine(); }} />

        <nav className="jx-steps" aria-label={PT.stepsNav[k]}>
          <ol>
            {PT.steps.map((pair, i) => {
              const label = pair[k]; const done = i < step; const on = i === step;
              const inner = <><b className="stamp ltr">{done ? <Check strokeWidth={2.4} aria-hidden="true" /> : String(i + 1).padStart(2, "0")}</b><em>{label}</em></>;
              return (
                <li key={i} className={done ? "done" : on ? "on" : ""} aria-current={on ? "step" : undefined}>
                  {done
                    ? <button type="button" onClick={() => goTo(i)} aria-label={PT.backTo[k].replace("{x}", label)}>{inner}</button>
                    : <span>{inner}</span>}
                </li>
              );
            })}
          </ol>
        </nav>

        <div id="wzBody" ref={formAnchorRef} className={result ? "jx-full" : "jx-grid"}>
          {result ? (
            <>
              <div className="jx-top4">
                <button type="button" onClick={prev} className="jx-back"><PrevIcon strokeWidth={1.8} aria-hidden="true" />{PT.backEdit[k]}</button>
              </div>
              {interestOnly
                ? <StepOccasionResult ticket={ticket} selected={selected} toggle={toggleService} payload={payload} other={otherText} />
                : <StepPackage city={cityLabel} manual={visionPath === "self"} onEventChange={setDate} eventType={eventType} budget={budgetCeiling} openDecor={hasDecor && (decorMode || "pick") === "pick"} asks={extraAsks(eventType, selected)} other={otherText} />}
            </>
          ) : (
            <>
              <div className="jx-card">
                {step < 3 && <PlannerTicketBar d={ticket} />}
                <div className="jx-in jx-anim" key={step}>
                  {step === 0 && (
                    <StepEventDetails
                      eventType={eventType}
                      setEventType={(v) => {
                        if (v === eventType) return;
                        // a new occasion starts from its own settings: its services, bands, details and guest limits
                        const p = profileOf(v);
                        setEventType(v); setSelected([]); setEndDate(""); setDetails({}); setBudgetBand(""); setBudget(0);
                        if (v !== "other") setCustomEventName("");
                        setSplitGuests(p.split);
                        setGuests(clampGuests(guests, guestCap(v, false))); setMenGuests(clampGuests(menGuests, p.cap)); setWomenGuests(clampGuests(womenGuests, p.cap));
                      }}
                      customEventName={customEventName} setCustomEventName={setCustomEventName}
                      city={city} setCity={setCity}
                      date={date} setDate={setDate}
                      endDate={endDate} setEndDate={setEndDate}
                      flexibleDate={flexibleDate} setFlexibleDate={setFlexibleDate}
                      guests={guests} setGuests={setGuests}
                      menGuests={menGuests} setMenGuests={setMenGuests}
                      womenGuests={womenGuests} setWomenGuests={setWomenGuests}
                      splitGuests={splitGuests} setSplitGuests={setSplitGuests}
                      budgetBand={budgetBand} setBudgetBand={setBudgetBand}
                      budget={budget} setBudget={setBudget}
                      details={details} setDetails={setDetails}
                    />
                  )}
                  {step === 1 && eventType && (
                    <StepJourneyServices eventType={eventType} selected={selected} toggle={toggleService} other={otherService} setOther={setOtherService} />
                  )}
                  {step === 2 && (
                    <StepVisionPaths
                      eventType={eventType}
                      path={visionPath}
                      setPath={setVisionPath}
                      vision={vision}
                      setVision={setVision}
                      blocks={blocks}
                      setBlock={setBlock}
                      visionRefs={visionRefs}
                      setVisionRefs={setVisionRefs}
                      hasDecor={hasDecor} decorMode={decorMode} setDecorMode={setDecorMode}
                    />
                  )}
                </div>
                <footer className="jx-nav">
                  <button type="button" onClick={prev} disabled={step === 0} className="jx-back">
                    <PrevIcon strokeWidth={1.8} aria-hidden="true" />
                    {step === 3 ? PT.backEdit[k] : PT.prev[k]}
                  </button>
                  {step < 3 && (
                    <div className="jx-next">
                      {nextHint && <span className="jx-req">{nextHint}</span>}
                      <button type="button" onClick={next} disabled={!canProceed} className="jx-go">
                        {step === 2 ? PT.arrange[k] : PT.next[k]}
                        <NextIcon strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </footer>
              </div>
              <PlannerTicket d={ticket} />
            </>
          )}
        </div>
      </div>
    </section>
  );
};
