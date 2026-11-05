import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Check, ArrowLeft, ArrowRight, Store, X } from "lucide-react";
import { vendorsService } from "@/domain";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  SketchIconInvitation,
  SketchIconServices,
  SketchIconPalette,
  SketchIconHandshake,
} from "./wizard/WizardSketches";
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
import { usePackage } from "./packages/PackageContext";
import { quickUnderstanding, enhanceUnderstanding } from "@/lib/matching/client";
import { parseText, type Engine } from "@/lib/matching/understanding";
import type { Service, EventDetails } from "@/lib/tklhPackages";
import { WizardVisual } from "./wizard/WizardVisual";
import {
  CATEGORIES, EVENT_TYPES, type EventTypeKey,
} from "./wizard/journeyData";
import { SAUDI_CITIES } from "./vendor/saudiPlaces";
import { fmtDate } from "@/i18n/format";
import { useSearchParams } from "react-router-dom";
import { useWizardDraft } from "@/lib/drafts/useWizardDraft";
import { DraftConflictDialog } from "@/lib/drafts/DraftConflictDialog";
import type { WizardDraft } from "@/lib/drafts/wizardDraft";
import { serviceAvailability, OFFER_LABEL, type Offer } from "@/domain/availability/scoped";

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
  const pkgCtx = usePackage();
  const { applyEngine } = pkgCtx;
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

  // Name of the provider the visitor arrived with, shown as a pinned badge.
  useEffect(() => {
    if (!pinnedVendorId) { setPinnedVendorName(""); return; }
    let alive = true;
    (async () => {
      const { data } = await vendorsService.getPublicVendorPage(pinnedVendorId);
      if (alive) {
        setPinnedVendorName((data as { business_name?: string } | null)?.business_name ?? "");
        setPinnedCategory((data as { category?: string } | null)?.category ?? "");
      }
    })();
    return () => { alive = false; };
  }, [pinnedVendorId]);

  // Phase 1: the pinned provider is a real vendor record, so its live availability for the chosen
  // date is read from the server (state only). The final request is validated again by the server.
  const [pinnedOffer, setPinnedOffer] = useState<Offer | null>(null);
  // Venues serve men/women independently: the visitor picks the section here unless the provider
  // page already passed one (?section=), so there is one section choice, never two.
  const [pinnedCategory, setPinnedCategory] = useState("");
  const presetSection = (["men", "women", "both"] as const).find((x) => x === searchParams.get("section")) ?? null;
  const [pinnedSection, setPinnedSection] = useState<"men" | "women" | "both">(presetSection ?? "both");
  const pinnedIsHall = pinnedCategory === "hall";
  useEffect(() => {
    if (!pinnedVendorId || !date) { setPinnedOffer(null); return; }
    let alive = true;
    serviceAvailability(pinnedVendorId, null, { date, section: pinnedIsHall ? pinnedSection : undefined })
      .then((r) => { if (alive) setPinnedOffer(r.state); });
    return () => { alive = false; };
  }, [pinnedVendorId, date, pinnedIsHall, pinnedSection]);

  // Step 3
  const [visionPath, setVisionPath] = useState<VisionPath>("team");
  const [vision, setVision] = useState("");
  const [blocks, setBlocks] = useState<VisionBlocks>({ venue: null, dinner: null, photo: null, mood: null });
  const setBlock = (g: VisionBlockGroup, v: string | null) =>
    setBlocks((b) => ({ ...b, [g]: v }));
  const [visionRefs, setVisionRefs] = useState<VisionRef[]>([]);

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
      if (totalGuests <= 0) miss.push(isAr ? "عدد الضيوف" : "Guest count");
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
  const finishEngine = (E: Engine | null, serial: number) => {
    if (serial !== engineSerial.current || !engineEvent.current) return;
    engineSerial.current++;
    if (engineTimer.current) clearTimeout(engineTimer.current);
    const event = applyEngine(E, engineEvent.current, engineServices.current);
    updateWizardEvent(event); setMatching(false); setStep(3); requestAnimationFrame(scrollFormIntoView);
  };
  const skipEngine = async () => {
    const serial = engineSerial.current;
    engineAbort.current?.abort();
    const quick = quickRef.current;
    finishEngine(quick, serial);
  };
  const goToFinal = async () => {
    const serviceMap: Record<string, Service> = {hall:"hall",decor:"decor",dinner:"dinner",hospitality:"hosp",photography:"photo",band:"band",audio:"sound",cars:"cars"};
    const services = [...new Set(selected.map(s => serviceMap[s]).filter((s): s is Service => !!s))];
    const event: EventDetails = {date, men:splitGuests?menGuests:Math.ceil(guests/2), women:splitGuests?womenGuests:Math.floor(guests/2), type:eventType === "other"?"مناسبة أخرى":eventDef?.ar??"زواج"};
    if (visionPath === "self") { applyEngine(null,event,services,true);setStep(3);requestAnimationFrame(scrollFormIntoView);return; }
    const chips = Object.entries(blocks).map(([group,value]) => {
      const map: Record<string,string> = {hall:"قاعة",resort:"منتجع",resthouse:"فنادق",lamb_feast:"ذبايحنا",classic:"كلاسيكي",modern:"مودرن بسيط",heritage:"تراثي"};
      return value ? map[value] ?? `${group}: ${value}` : "";
    }).filter(Boolean);
    const image = visionRefs.find(r=>r.kind==="file"&&/\.(png|jpe?g|webp)$/i.test(r.name))?.url;
    if (!vision.trim() && !chips.length && !image) { applyEngine(null,event,services);setStep(3);requestAnimationFrame(scrollFormIntoView);return; }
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
      visionRefs: visionRefs.map((r) => ({ kind: r.kind, url: r.url, name: r.name, tag: r.tag })),
      language: i18n.language,
      preferredVendorId: preferredVendorId || null,
      preferredVendorSection: preferredVendorId && pinnedIsHall ? pinnedSection : null,
    }),
    [eventType, customEventName, city, date, endDate, flexibleDate, totalGuests, splitGuests, menGuests, womenGuests, selected, visionPath, vision, blocks, visionRefs, i18n.language, preferredVendorId, pinnedIsHall, pinnedSection],
  );


  // Phase 1 isolated: autosave of the whole journey (answers, progress, section, package + studio).
  const draftWizard = useMemo(() => ({
    step, eventType, customEventName, city, date, endDate, flexibleDate, guests, menGuests, womenGuests, splitGuests,
    selected, pinnedVendorId, pinnedSection, visionPath, vision, blocks: blocks as unknown as Record<string, string | null>,
    visionRefs: visionRefs.map((r) => ({ kind: r.kind, url: r.url, name: r.name, tag: r.tag })),
  }), [step, eventType, customEventName, city, date, endDate, flexibleDate, guests, menGuests, womenGuests, splitGuests, selected, pinnedVendorId, pinnedSection, visionPath, vision, blocks, visionRefs]);
  const draftPkg = useMemo(() => ({ tier: pkgCtx.tier, state: pkgCtx.state, manual: pkgCtx.manual }), [pkgCtx.tier, pkgCtx.state, pkgCtx.manual]);
  const applyDraft = (d: WizardDraft) => {
    const w = d.wizard;
    setEventType(w.eventType as EventTypeKey | ""); setCustomEventName(w.customEventName); setCity(w.city);
    setDate(w.date); setEndDate(w.endDate); setFlexibleDate(w.flexibleDate); setGuests(w.guests);
    setMenGuests(w.menGuests); setWomenGuests(w.womenGuests); setSplitGuests(w.splitGuests);
    // a provider link (?vendorId=&category=) opened now always wins over the saved draft
    const urlVendor = searchParams.get("vendorId");
    const urlService = VENDOR_CATEGORY_TO_SERVICE[searchParams.get("category") ?? ""];
    setSelected(urlService && !w.selected.includes(urlService) ? [...w.selected, urlService] : w.selected);
    if (!urlVendor) setPinnedVendorId(w.pinnedVendorId);
    if (!presetSection && (!urlVendor || urlVendor === w.pinnedVendorId)) setPinnedSection(w.pinnedSection);
    setVisionPath(w.visionPath as VisionPath); setVision(w.vision);
    setBlocks({ venue: null, dinner: null, photo: null, mood: null, ...w.blocks } as VisionBlocks);
    setVisionRefs(w.visionRefs.map((r, i) => ({ ...r, id: `draft-${i}` })) as VisionRef[]);
    if (d.package) pkgCtx.restore(d.package as Parameters<typeof pkgCtx.restore>[0]);
    setStep(w.step);
  };
  const draft = useWizardDraft({ wizard: draftWizard, pkg: draftPkg, apply: applyDraft });
  const draftLabel = { idle: "", local: isAr ? "حُفظت المسودة على هذا الجهاز" : "Draft saved on this device",
    saving: isAr ? "جارٍ حفظ المسودة…" : "Saving draft…", saved: isAr ? "حُفظت المسودة في حسابك" : "Draft saved to your account",
    offline: isAr ? "حُفظت على هذا الجهاز، وسنعيد المحاولة" : "Saved on this device; will retry",
    conflict: isAr ? "يوجد اختلاف بين مسودتين" : "Two drafts differ" }[draft.status];

  const stepLabels = [
    isAr ? "تفاصيل المناسبة" : "Event details",
    isAr ? "اختيار الخدمات" : "Services",
    isAr ? "ارسم رؤيتك" : "Your vision",
    isAr ? "باقتك" : "Your package",
  ];
  const stepIcons = [SketchIconInvitation, SketchIconServices, SketchIconPalette, SketchIconHandshake];

  const PrevIcon = isAr ? ArrowRight : ArrowLeft;
  const NextIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <section id="wizard" className="relative overflow-x-hidden bg-background py-20 sm:py-28">
      <DraftConflictDialog conflict={draft.conflict} onChoose={(k) => { void draft.resolveConflict(k); }} />
      {draftLabel && <p data-testid="draft-status" role="status" className="mx-auto mb-2 max-w-6xl px-4 text-xs text-muted-foreground sm:px-6">{draftLabel}</p>}
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center"
        >
          <h2 className="font-arabic text-balance text-3xl font-semibold text-foreground sm:text-5xl">
            {t("wizard.title")}
          </h2>
          {pinnedVendorId && (
            <div className="mt-5 flex justify-center">
              <div className="flex items-center gap-2 rounded-full border border-[hsl(var(--gold))]/50 bg-secondary px-4 py-2 shadow-card">
                <Store className="h-4 w-4 text-primary" />
                <span className="font-arabic text-xs font-semibold text-foreground sm:text-sm">
                  {isAr ? "المزوّد المختار: " : "Selected provider: "}
                  <span className="text-primary">
                    {pinnedVendorName || (isAr ? "جاري التحميل…" : "Loading…")}
                  </span>
                  {pinnedOffer && (
                    <span data-availability={pinnedOffer} className={pinnedOffer === "unavailable" ? "ms-2 text-destructive" : "ms-2 text-muted-foreground"}>
                      · {OFFER_LABEL[pinnedOffer]}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setPinnedVendorId("")}
                  aria-label={isAr ? "إلغاء تثبيت المزوّد" : "Unpin provider"}
                  className="ms-1 grid h-5 w-5 place-items-center rounded-full bg-foreground/10 text-foreground/70 transition-colors hover:bg-foreground/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
          {pinnedVendorId && pinnedIsHall && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2" role="radiogroup" aria-label={isAr ? "القسم المطلوب" : "Requested section"}>
              <span className="font-arabic text-xs text-muted-foreground">{isAr ? "القسم المطلوب:" : "Section:"}</span>
              {([["men", isAr ? "قسم الرجال" : "Men"], ["women", isAr ? "قسم النساء" : "Women"], ["both", isAr ? "القاعة كاملة" : "Entire venue"]] as const).map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={pinnedSection === k}
                  disabled={!!presetSection && presetSection !== k}
                  onClick={() => setPinnedSection(k)}
                  className={`rounded-full border px-3 py-1 font-arabic text-xs transition-colors disabled:opacity-40 ${pinnedSection === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-secondary"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </motion.div>

        <EngineOverlay open={matching} hasImage={visionRefs.some(r=>r.kind==="file"&&/\.(png|jpe?g|webp)$/i.test(r.name))} onSkip={() => { void skipEngine(); }} />

        <div className="mx-auto mt-10 max-w-3xl lg:hidden">
          <WizardVisual step={step} variant="header" />
        </div>

        {/* Stepper — 4 steps */}
        <div className="mx-auto mt-8 w-full max-w-3xl px-1">
          <div className="flex items-center justify-center gap-1.5">
            {stepLabels.map((label, i) => {
              const isActive = i === step;
              const isComplete = i < step;
              const StepIcon = stepIcons[i];
              return (
                <div key={label} className="flex items-center gap-1.5">
                  <div className="flex flex-col items-center">
                    <motion.div
                      animate={{ scale: isActive ? 1.06 : 1 }}
                      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                      className={`grid h-11 w-11 place-items-center rounded-full transition-colors duration-500 ${
                        isComplete || isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-foreground/55"
                      } ${isActive ? "ring-1 ring-[hsl(var(--gold))]/60 ring-offset-2 ring-offset-background" : ""}`}
                    >
                      {isComplete ? <Check className="h-4 w-4" /> : <StepIcon className="h-5 w-5" />}
                    </motion.div>
                    <span
                      className={`mt-2 hidden whitespace-nowrap font-arabic text-[11px] font-medium sm:block ${
                        isActive ? "text-primary" : "text-foreground/55"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                  {i < stepLabels.length - 1 && (
                    <div className="relative h-[3px] w-9 overflow-hidden rounded-full bg-primary/15 sm:w-14">
                      <motion.div
                        initial={false}
                        animate={{ scaleX: i < step ? 1 : 0 }}
                        style={{ originX: isAr ? 1 : 0 }}
                        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-full bg-primary"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div
          ref={formAnchorRef}
          className={step === 3 ? "mt-10 min-w-0" : "mt-10 grid gap-0 overflow-hidden rounded-3xl border border-border bg-card shadow-luxury lg:grid-cols-[minmax(0,340px),1fr]"}
        >
          {step < 3 && <WizardVisual step={step} variant="side" />}

          <div className="flex min-w-0 flex-col">
            <div className="relative flex-1 overflow-hidden">
              <AnimatePresence mode="wait">
                {step === 0 && (
                  <StepEventDetails
                    eventType={eventType}
                    setEventType={(v) => {
                      setEventType(v); setSelected([]); setEndDate("");
                      if (v !== "other") setCustomEventName("");
                      setSplitGuests(v === "wedding" || v === "malka");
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
                  />

                )}
                {step === 1 && eventType && (
                  <StepJourneyServices
                    eventType={eventType}
                    selected={selected}
                    toggle={toggleService}
                  />
                )}
                {step === 2 && (
                  <StepVisionPaths
                    path={visionPath}
                    setPath={setVisionPath}
                    vision={vision}
                    setVision={setVision}
                    blocks={blocks}
                    setBlock={setBlock}
                    visionRefs={visionRefs}
                    setVisionRefs={setVisionRefs}
                  />
                )}
                {step === 3 && <StepPackage city={cityLabel} manual={visionPath === "self"} onEventChange={setDate} />}
              </AnimatePresence>
            </div>

            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border bg-secondary/30 px-4 py-4 sm:px-8">
              <Button
                variant="ghost"
                onClick={prev}
                disabled={step === 0}
                size="sm"
                className="min-h-[44px] rounded-full text-foreground"
              >
                <PrevIcon className="me-2 h-4 w-4" />
                {step === 3 ? (isAr ? "رجوع للتعديل" : "Back to edit") : t("common.previous")}
              </Button>
              {step < 3 && (
                <div className="flex flex-col items-end gap-1">
                  <Button
                    onClick={next}
                    size="sm"
                    disabled={!canProceed}
                    className="min-h-[44px] rounded-full bg-primary px-6 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  >
                    {t("common.next")}
                    <NextIcon className="ms-2 h-4 w-4" />
                  </Button>
                  {nextHint && (
                    <span className="font-arabic text-[11px] font-medium text-foreground/60">{nextHint}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
