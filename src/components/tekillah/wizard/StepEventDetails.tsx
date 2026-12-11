import { useEffect, useRef, useState } from "react";
import { format, parse, isValid } from "date-fns";
import { ar as arLocale, enUS } from "date-fns/locale";
import { CalendarIcon, Heart, Gem, Crown, Presentation, Cake, Baby, GraduationCap, Sparkles, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SAUDI_CITIES } from "@/components/tekillah/vendor/saudiPlaces";
import { num } from "@/lib/tklhPackages";
import { CUSTOM_IDEAS, DATE_COPY, PLANNER, PT } from "@/design/planner";
import { HallSketch } from "@/components/tekillah/planner/HallSketch";
import { StepHead, digits, usePt, type Tx } from "@/components/tekillah/planner/parts";
import { EVENT_TYPES, type EventTypeKey } from "./journeyData";
import { bandsOf, clampGuests, guestCap, pickRange, profileOf, rangeOf, toggleDetail, type Details } from "@/lib/planner/occasion";
import { ensureRoomBelow } from "@/lib/onePopover";

const ISO = "yyyy-MM-dd";
const DISPLAY = "dd/MM/yyyy";
const isoToDate = (iso: string): Date | undefined => {
  if (!iso) return undefined;
  const d = parse(iso, ISO, new Date());
  return isValid(d) ? d : undefined;
};

const ICONS: Record<EventTypeKey, typeof Heart> = {
  wedding: Heart, engagement: Gem, malka: Crown, conference: Presentation, birthday: Cake, newborn: Baby,
  graduation: GraduationCap, other: Sparkles,
};

/** The only city Tklh can serve today — everything else shows a "soon" tag. */
const OPEN_CITY = "Riyadh";
/** Height the open calendar needs under its field. */
const CAL_ROOM = 380;
/** Weekday letters from Sunday, as in the model. */
const DAY_LETTERS: [string[], string[]] = [["ح", "ن", "ث", "ر", "خ", "ج", "س"], ["S", "M", "T", "W", "T", "F", "S"]];

interface Props {
  eventType: EventTypeKey | "";
  setEventType: (v: EventTypeKey) => void;
  customEventName: string; setCustomEventName: (v: string) => void;
  city: string; setCity: (v: string) => void;
  date: string; setDate: (v: string) => void;
  endDate: string; setEndDate: (v: string) => void;
  flexibleDate: boolean; setFlexibleDate: (v: boolean) => void;
  guests: number; setGuests: (v: number) => void;
  menGuests: number; setMenGuests: (v: number) => void;
  womenGuests: number; setWomenGuests: (v: number) => void;
  splitGuests: boolean; setSplitGuests: (v: boolean) => void;
  /** "" = not set, "exact" = the customer types a number, otherwise a key of the site's budget bands. */
  budgetBand: string; setBudgetBand: (v: string) => void;
  budget: number; setBudget: (v: number) => void;
  /** The optional details block of the occasion (Arabic option text per group). */
  details: Details; setDetails: (v: Details) => void;
}

export const StepEventDetails = ({
  eventType, setEventType, customEventName, setCustomEventName,
  city, setCity, date, setDate, endDate, setEndDate,
  flexibleDate, setFlexibleDate, guests, setGuests,
  menGuests, setMenGuests, womenGuests, setWomenGuests, splitGuests, setSplitGuests,
  budgetBand, setBudgetBand, budget, setBudget, details, setDetails,
}: Props) => {
  const { ar, tx, sar } = usePt();
  const locale = ar ? arLocale : enUS;
  const def = EVENT_TYPES.find((e) => e.key === eventType);
  const pf = profileOf(eventType); const canSplit = pf.split; const k = ar ? 0 : 1;
  const cap = guestCap(eventType, splitGuests); const bands = bandsOf(eventType);
  const row = { cap, step: pf.step, gmax: pf.gmax, tx, type: eventType, k };
  const selectedDate = isoToDate(date);
  const selectedEndDate = isoToDate(endDate);
  const total = splitGuests ? menGuests + womenGuests : guests;
  const copy = eventType ? DATE_COPY[eventType] : null;
  const budgetInput = useRef<HTMLInputElement>(null);
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  // After the occasion is picked, the page glides down to the first field (the date, or the name field for «أخرى»), as in the model.
  const rest = useRef<HTMLDivElement>(null); const custom = useRef<HTMLInputElement>(null); const picked = useRef(false);
  useEffect(() => {
    if (!picked.current || !eventType) return; picked.current = false;
    const target = eventType === "other" ? custom.current : rest.current; if (!target) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const steps = document.querySelector<HTMLElement>(".tkj .jx-steps"); const cs = steps ? getComputedStyle(steps) : null;
    const off = steps && cs && (cs.position === "sticky" || cs.position === "fixed") ? (parseFloat(cs.top) || 0) + steps.offsetHeight : 72;
    window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - off - 24), behavior: calm ? "auto" : "smooth" });
    if (eventType === "other") { const t = window.setTimeout(() => custom.current?.focus({ preventScroll: true }), calm ? 0 : 450); return () => window.clearTimeout(t); }
  }, [eventType]);

  return (
    <div className="wz-step">
      <StepHead i={0} title={tx(PT.s1)} sub={tx(PT.s1Sub)} />

      <div className="mt-6">
        <span className="jx-lab" id="wz-type">{tx(PT.type)}</span>
        <div className="jx-tiles" role="group" aria-labelledby="wz-type">
          {EVENT_TYPES.map((e) => {
            const Icon = ICONS[e.key];
            return (
              <button key={e.key} type="button" onClick={() => { picked.current = eventType !== e.key; setEventType(e.key); }} aria-pressed={eventType === e.key} className="jx-tile">
                <span className="jx-ic"><Icon strokeWidth={1.5} aria-hidden="true" /></span>
                <span className="jx-tl">{ar ? e.ar : e.en}</span>
              </button>
            );
          })}
        </div>
        {eventType === "other" && (
          <>
            <Input
              ref={custom}
              value={customEventName}
              onChange={(e) => setCustomEventName(e.target.value)}
              placeholder={tx(PT.customPh)}
              className="mt-3 h-12 rounded-xl font-arabic"
              aria-label={tx(PT.type)}
            />
            <div className="jx-sug"><span>{tx(PT.orPick)}</span>{CUSTOM_IDEAS.map(p => { const x = tx(p); return <button key={p[0]} type="button" className="wz-chip" aria-pressed={customEventName.trim() === x} onClick={() => setCustomEventName(x)}>{x}</button>; })}</div>
          </>
        )}
      </div>

      {def && copy && (
        <div className="mt-7 space-y-6 wz-rest" ref={rest}>
          {/* Date */}
          <div className="space-y-2">
            <span className="jx-lab">{tx(copy[0])}</span>
            <div className={cn("grid gap-2", def.dateMode === "range" ? "sm:grid-cols-2" : "")}>
              <DateField
                value={selectedDate} label={def.dateMode === "range" ? tx(PT.from) : ""} placeholder={tx(copy[1])} locale={locale} ar={ar} days={tx(PT.days)}
                onSelect={(d) => { setDate(d ? format(d, ISO) : ""); if (d && selectedEndDate && selectedEndDate < d) setEndDate(""); }}
                min={today}
              />
              {def.dateMode === "range" && (
                <DateField
                  value={selectedEndDate} label={tx(PT.to)} placeholder={tx(copy[1])} locale={locale} ar={ar} days={tx(PT.days)} disabled={!selectedDate}
                  onSelect={(d) => setEndDate(d ? format(d, ISO) : "")}
                  min={selectedDate ?? today}
                />
              )}
            </div>

            {canSplit && (
              <div className="tk-flex-w">
                <button type="button" role="switch" id="flex-date" aria-checked={flexibleDate} onClick={() => setFlexibleDate(!flexibleDate)} className={cn("tk-flex", flexibleDate && "on")}>
                  <span className="tk-flex-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M12 12.6l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3Z" /></svg></span>
                  <span className="tk-flex-tx"><b>{tx(PT.flexT)}</b><span>{tx(PT.flexD)}</span></span>
                  <span className="tk-sw" aria-hidden="true"><i /></span>
                </button>
                {flexibleDate && <p className="tk-flex-note"><Check aria-hidden="true" />{tx(PT.flexOn)}</p>}
              </div>
            )}
          </div>

          {/* City — Riyadh is the only city we can serve today; the rest stay visible but disabled with their own "soon" tag. */}
          <div className="space-y-2">
            <span className="jx-lab" id="wz-city">{tx(PT.city)}</span>
            <Select value={city} onValueChange={setCity}>
              <SelectTrigger className="h-12 rounded-xl font-arabic" aria-labelledby="wz-city">
                <SelectValue placeholder={tx(PT.cityPh)} />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {SAUDI_CITIES.map((c) => {
                  const open = c.en === OPEN_CITY;
                  return (
                    <SelectItem key={c.en} value={c.en} disabled={!open} className="font-arabic">
                      <span className="flex items-center gap-2">
                        {ar ? c.ar : c.en}
                        {!open && <span className="rounded-full border border-primary/30 px-1.5 py-0.5 text-[10px] text-primary/70">{tx(PT.soon)}</span>}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Guests — wedding & malka usually split into two sections */}
          <div className="space-y-3 wz-box">
            <div className="flex items-baseline justify-between gap-2">
              <span className="jx-lab">{canSplit ? tx(PT.guests) : tx(PT.countOf, { x: tx(pf.glabel) })}</span>
              <span className="wz-hint" aria-live="polite">{total ? tx(PT.totalU, { n: num(total), u: tx(pf.unit) }) : tx(PT.guestsHint)}</span>
            </div>
            {splitGuests ? (
              <>
                <GuestRow label={tx(PT.men)} value={menGuests} onChange={setMenGuests} {...row} />
                <GuestRow label={tx(PT.women)} value={womenGuests} onChange={setWomenGuests} {...row} />
                <button type="button" onClick={() => setSplitGuests(false)} className="wz-link">{tx(PT.noSplit)}</button>
              </>
            ) : (
              <>
                <GuestRow label={tx(canSplit ? PT.all : pf.glabel)} value={guests} onChange={setGuests} {...row} />
                {canSplit && <button type="button" onClick={() => setSplitGuests(true)} className="wz-link">{tx(PT.split)}</button>}
              </>
            )}
            {pf.gnote && <p className="wz-note">{tx(pf.gnote)}</p>}
            {total > 0 && <HallSketch type={eventType} split={splitGuests} men={menGuests} women={womenGuests} guests={guests} tx={tx} />}
          </div>

          {/* The occasion's own details (optional), as in the model */}
          {pf.ex && pf.exT && (
            <div className="space-y-3 wz-box jx-ex">
              <div className="flex items-baseline justify-between gap-2">
                <span className="jx-lab">{tx(pf.exT)}</span>
                <span className="wz-hint">{tx(PT.optional)}</span>
              </div>
              {pf.ex.map(g => (
                <div key={g.key} className="jx-exg" role="group" aria-label={tx(g.label)}>
                  <span className="jx-exl">{tx(g.label)}{g.multi && <> <small>{tx(PT.many)}</small></>}</span>
                  <div className="wz-chips">
                    {g.options.map(o => <button key={o[0]} type="button" className="wz-chip" aria-pressed={(details[g.key] ?? []).includes(o[0])} onClick={() => setDetails(toggleDetail(details, g.key, o[0], g.multi))}>{o[k]}</button>)}
                  </div>
                </div>
              ))}
              {pf.exNote && <p className="wz-note">{tx(pf.exNote)}</p>}
            </div>
          )}

          {/* Budget — optional; each occasion has its own bands */}
          <div className="space-y-3 wz-box">
            <div className="flex items-baseline justify-between gap-2">
              <span className="jx-lab" id="wz-budget">{tx(PT.budget)}</span>
              <span className="wz-hint">{tx(PT.optional)}</span>
            </div>
            {budgetBand === "exact" ? (
              <>
                <div className="wz-money">
                  <input ref={budgetInput} type="text" inputMode="numeric" autoFocus value={budget ? num(budget) : ""} placeholder={tx(pf.bph)} aria-label={tx(PT.budgetAria)}
                    onChange={(e) => { const v = digits(e.target.value); setBudget(v ? parseInt(v, 10) : 0); }} />
                  <span>{sar}</span>
                </div>
                <button type="button" className="wz-link" onClick={() => { setBudgetBand(""); setBudget(0); }}>{tx(PT.backBands)}</button>
              </>
            ) : (
              <div className="wz-chips" role="group" aria-labelledby="wz-budget">
                {bands.map(b => <button key={b.key} type="button" className="wz-chip" aria-pressed={budgetBand === b.key} onClick={() => setBudgetBand(budgetBand === b.key ? "" : b.key)}>{b.label[k]}</button>)}
                <button type="button" className="wz-chip ghost" onClick={() => { setBudgetBand("exact"); setBudget(0); }}>{tx(PT.exact)}</button>
              </div>
            )}
            <p className="wz-note">{tx(PT.budgetNote)}</p>
          </div>
        </div>
      )}
    </div>
  );
};

/** One guest counter in the model's shape, on the occasion's own scale. */
const GuestRow = ({ label, value, onChange, tx, cap, step, gmax, type, k }: { label: string; value: number; onChange: (v: number) => void; tx: Tx; cap: number; step: number; gmax: number; type: EventTypeKey | ""; k: number }) => {
  const set = (v: number) => onChange(clampGuests(v, cap)); const max = Math.min(gmax, cap); const cur = rangeOf(type, value);
  return (
    <div className="wz-grow jx-g">
      <div className="jx-gtop">
        <span className="jx-gl">{label}</span>
        <div className="jx-gv" dir="ltr">
          <button type="button" aria-label={`${tx(PT.less)}: ${label}`} disabled={value <= 0} onClick={() => set(value - step)}>−</button>
          <input type="text" inputMode="numeric" value={value || ""} placeholder="0" aria-label={tx(PT.countOf, { x: label })}
            onChange={(e) => { const v = digits(e.target.value); set(v ? parseInt(v, 10) : 0); }} />
          <button type="button" aria-label={`${tx(PT.more)}: ${label}`} disabled={value >= cap} onClick={() => set(value + step)}>+</button>
        </div>
      </div>
      {PLANNER.guestSlider && (
        <>
          <input type="range" className="jx-range" min={0} max={max} step={step} value={Math.min(value, max)} aria-label={tx(PT.slide, { x: label })}
            style={{ ["--p" as string]: `${(Math.min(value, max) / max * 100).toFixed(1)}%` }} onChange={(e) => set(Number(e.target.value))} />
          <div className="jx-scale" aria-hidden="true">{[0, .25, .5, .75, 1].map(f => <span key={f}>{f === 1 && cap > max ? "+" : ""}{num(Math.round(max * f))}</span>)}</div>
        </>
      )}
      {/* the model's quick ranges: a press sets the counter, the range a typed count falls in is marked */}
      <div className="wz-chips jx-quick" role="group" aria-label={`${tx(PT.quick)}: ${label}`}>
        {profileOf(type).ranges.map(r => <button key={r.key} type="button" className="wz-chip" aria-pressed={cur === r.key} onClick={() => set(pickRange(type, r.key, value))}>{r.label[k]}</button>)}
      </div>
    </div>
  );
};

const DateField = ({
  value, onSelect, label, placeholder, locale, min, disabled, ar, days,
}: {
  value?: Date;
  onSelect: (d?: Date) => void;
  label: string; placeholder: string;
  locale: typeof enUS;
  min: Date;
  disabled?: boolean; ar: boolean; days: string;
}) => {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLButtonElement>(null);
  // The calendar always opens under its field: when there is no room below, the page moves up first.
  const toggle = (o: boolean) => {
    if (o) ensureRoomBelow(field.current, CAL_ROOM);
    setOpen(o);
  };
  return (
  <Popover open={open} onOpenChange={toggle}>
    <PopoverTrigger asChild>
      <Button
        ref={field}
        type="button"
        variant="outline"
        disabled={disabled}
        className={cn("jx-date h-12 w-full justify-start rounded-xl px-4 text-start font-normal tabular-nums", !value && "text-muted-foreground")}
      >
        <CalendarIcon className="me-2 h-4 w-4 opacity-70" />
        {label && <span className="me-2 font-arabic text-xs text-foreground/60">{label}</span>}
        <span dir={value ? "ltr" : undefined} className="tabular-nums font-arabic">{value ? format(value, DISPLAY) : placeholder}</span>
      </Button>
    </PopoverTrigger>
    {/* under the field, on the field's own starting edge (the popper mirrors "start" to the right in Arabic) */}
    <PopoverContent className="jx-cal w-auto p-0" side="bottom" align="start" sideOffset={6} avoidCollisions={false}
      // focus goes to the chosen day (or today) without the browser moving the page under the open calendar
      onOpenAutoFocus={(e) => { e.preventDefault(); const box = e.currentTarget as HTMLElement; (box.querySelector<HTMLElement>('button[name="day"][aria-selected="true"]') ?? box.querySelector<HTMLElement>('button[name="day"][tabindex="0"]') ?? box).focus({ preventScroll: true }); }} aria-label={days}>
      <Calendar
        mode="single"
        selected={value}
        onSelect={(d) => { onSelect(d); if (d) setOpen(false); }}
        disabled={(d) => d < min}
        defaultMonth={value ?? min}
        locale={locale}
        dir={ar ? "rtl" : "ltr"}
        weekStartsOn={0}
        formatters={{ formatWeekdayName: (d) => DAY_LETTERS[ar ? 0 : 1][d.getDay()] }}
        className="pointer-events-auto p-3"
      />
    </PopoverContent>
  </Popover>
  );
};
