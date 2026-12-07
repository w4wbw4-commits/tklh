import { useRef } from "react";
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
import { BUDGET_BANDS, EVENT_TYPES, type EventTypeKey } from "./journeyData";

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
/** The site's guest limits (unchanged by R5). */
const GUEST_MAX = 5000, GUEST_STEP = 10;
/** The bands a customer can pick; «لسا ما حددت رقم» is the field left empty. */
const BANDS = BUDGET_BANDS.filter(b => b.key !== "undecided");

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
}

export const StepEventDetails = ({
  eventType, setEventType, customEventName, setCustomEventName,
  city, setCity, date, setDate, endDate, setEndDate,
  flexibleDate, setFlexibleDate, guests, setGuests,
  menGuests, setMenGuests, womenGuests, setWomenGuests, splitGuests, setSplitGuests,
  budgetBand, setBudgetBand, budget, setBudget,
}: Props) => {
  const { ar, tx, sar } = usePt();
  const locale = ar ? arLocale : enUS;
  const def = EVENT_TYPES.find((e) => e.key === eventType);
  const canSplit = eventType === "wedding" || eventType === "engagement" || eventType === "malka";
  const selectedDate = isoToDate(date);
  const selectedEndDate = isoToDate(endDate);
  const total = splitGuests ? menGuests + womenGuests : guests;
  const copy = eventType ? DATE_COPY[eventType] : null;
  const budgetInput = useRef<HTMLInputElement>(null);
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  return (
    <div className="wz-step">
      <StepHead i={0} title={tx(PT.s1)} sub={tx(PT.s1Sub)} />

      <div className="mt-6">
        <span className="jx-lab" id="wz-type">{tx(PT.type)}</span>
        <div className="jx-tiles" role="group" aria-labelledby="wz-type">
          {EVENT_TYPES.map((e) => {
            const Icon = ICONS[e.key];
            return (
              <button key={e.key} type="button" onClick={() => setEventType(e.key)} aria-pressed={eventType === e.key} className="jx-tile">
                <span className="jx-ic"><Icon strokeWidth={1.5} aria-hidden="true" /></span>
                <span className="jx-tl">{ar ? e.ar : e.en}</span>
              </button>
            );
          })}
        </div>
        {eventType === "other" && (
          <>
            <Input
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
        <div className="mt-7 space-y-6 wz-rest">
          {/* Date */}
          <div className="space-y-2">
            <span className="jx-lab">{tx(copy[0])}</span>
            <div className={cn("grid gap-2", def.dateMode === "range" ? "sm:grid-cols-2" : "")}>
              <DateField
                value={selectedDate} label={def.dateMode === "range" ? tx(PT.from) : ""} placeholder={tx(copy[1])} locale={locale}
                onSelect={(d) => { setDate(d ? format(d, ISO) : ""); if (d && selectedEndDate && selectedEndDate < d) setEndDate(""); }}
                min={today}
              />
              {def.dateMode === "range" && (
                <DateField
                  value={selectedEndDate} label={tx(PT.to)} placeholder={tx(copy[1])} locale={locale} disabled={!selectedDate}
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
              <span className="jx-lab">{tx(PT.guests)}</span>
              <span className="wz-hint" aria-live="polite">{total ? tx(PT.total, { n: num(total) }) : tx(PT.guestsHint)}</span>
            </div>
            {splitGuests ? (
              <>
                <GuestRow label={tx(PT.men)} value={menGuests} onChange={setMenGuests} tx={tx} />
                <GuestRow label={tx(PT.women)} value={womenGuests} onChange={setWomenGuests} tx={tx} />
                <button type="button" onClick={() => setSplitGuests(false)} className="wz-link">{tx(PT.noSplit)}</button>
              </>
            ) : (
              <>
                <GuestRow label={tx(PT.all)} value={guests} onChange={setGuests} tx={tx} />
                {canSplit && <button type="button" onClick={() => setSplitGuests(true)} className="wz-link">{tx(PT.split)}</button>}
              </>
            )}
            {total > 0 && <HallSketch split={splitGuests} men={menGuests} women={womenGuests} guests={guests} kosha={eventType === "newborn"} tx={tx} />}
          </div>

          {/* Budget — optional; the bands are the site's own */}
          <div className="space-y-3 wz-box">
            <div className="flex items-baseline justify-between gap-2">
              <span className="jx-lab" id="wz-budget">{tx(PT.budget)}</span>
              <span className="wz-hint">{tx(PT.optional)}</span>
            </div>
            {budgetBand === "exact" ? (
              <>
                <div className="wz-money">
                  <input ref={budgetInput} type="text" inputMode="numeric" autoFocus value={budget ? num(budget) : ""} aria-label={tx(PT.budgetAria)}
                    onChange={(e) => { const v = digits(e.target.value); setBudget(v ? Math.min(5000000, parseInt(v, 10)) : 0); }} />
                  <span>{sar}</span>
                </div>
                <button type="button" className="wz-link" onClick={() => { setBudgetBand(""); setBudget(0); }}>{tx(PT.backBands)}</button>
              </>
            ) : (
              <div className="wz-chips" role="group" aria-labelledby="wz-budget">
                {BANDS.map(b => <button key={b.key} type="button" className="wz-chip" aria-pressed={budgetBand === b.key} onClick={() => setBudgetBand(budgetBand === b.key ? "" : b.key)}>{ar ? b.ar : b.en}</button>)}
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

/** One guest counter in the model's shape. The slider shows only once the owner approves its scale. */
const GuestRow = ({ label, value, onChange, tx }: { label: string; value: number; onChange: (v: number) => void; tx: Tx }) => {
  const slider = PLANNER.guestSlider;
  const set = (v: number) => onChange(Math.max(0, Math.min(GUEST_MAX, v)));
  return (
    <div className="wz-grow jx-g">
      <div className="jx-gtop">
        <span className="jx-gl">{label}</span>
        <div className="jx-gv" dir="ltr">
          <button type="button" aria-label={`${tx(PT.less)}: ${label}`} disabled={value <= 0} onClick={() => set(value - GUEST_STEP)}>−</button>
          <input type="text" inputMode="numeric" value={value || ""} placeholder="0" aria-label={tx(PT.countOf, { x: label })}
            onChange={(e) => { const v = digits(e.target.value); set(v ? parseInt(v, 10) : 0); }} />
          <button type="button" aria-label={`${tx(PT.more)}: ${label}`} disabled={value >= GUEST_MAX} onClick={() => set(value + GUEST_STEP)}>+</button>
        </div>
      </div>
      {slider && (
        <>
          <input type="range" className="jx-range" min={0} max={slider.max} step={slider.step} value={Math.min(value, slider.max)} aria-label={tx(PT.slide, { x: label })}
            style={{ ["--p" as string]: `${(Math.min(value, slider.max) / slider.max * 100).toFixed(1)}%` }} onChange={(e) => set(Number(e.target.value))} />
          <div className="jx-scale" aria-hidden="true">{[0, .25, .5, .75, 1].map(f => <span key={f}>{f === 1 && GUEST_MAX > slider.max ? "+" : ""}{num(slider.max * f)}</span>)}</div>
        </>
      )}
    </div>
  );
};

const DateField = ({
  value, onSelect, label, placeholder, locale, min, disabled,
}: {
  value?: Date;
  onSelect: (d?: Date) => void;
  label: string; placeholder: string;
  locale: typeof enUS;
  min: Date;
  disabled?: boolean;
}) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button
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
    <PopoverContent className="w-auto p-0" align="start">
      <Calendar
        mode="single"
        selected={value}
        onSelect={onSelect}
        disabled={(d) => d < min}
        locale={locale}
        weekStartsOn={6}
        initialFocus
        className="pointer-events-auto p-3"
      />
    </PopoverContent>
  </Popover>
);
