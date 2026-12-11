import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Users, Hand, Check } from "lucide-react";
import { VisionReferences, type VisionRef } from "./VisionReferences";
import { IDEAS, PLANNER, PT, yours } from "@/design/planner";
import { StepHead, usePt } from "@/components/tekillah/planner/parts";
import type { EventTypeKey } from "./journeyData";
import { PROFILES } from "@/design/occasions";
import { DecorAsk, type DecorMode } from "@/components/tekillah/planner/DecorAsk";

export type VisionPath = "team" | "self";
export type VisionBlockGroup = "venue" | "dinner" | "photo" | "mood";
export interface VisionBlocks { venue: string | null; dinner: string | null; photo: string | null; mood: string | null }

export const VISION_GROUPS: Array<{
  group: VisionBlockGroup; labelAr: string; labelEn: string;
  options: Array<{ value: string; ar: string; en: string }>;
}> = [
  {
    group: "venue", labelAr: "مكان", labelEn: "Venue",
    options: [
      { value: "hall", ar: "قاعة", en: "Hall" },
      { value: "resort", ar: "منتجع", en: "Resort" },
      { value: "resthouse", ar: "فنادق", en: "Rest house" },
    ],
  },
  {
    group: "dinner", labelAr: "عشاء", labelEn: "Dinner",
    options: [
      { value: "seated_buffet", ar: "قعود مع بوفيه مفتوح", en: "Seated with open buffet" },
      { value: "lamb_feast", ar: "ذبائح ", en: "Whole lamb feast" },
      { value: "buffet_only", ar: "بوفيه فقط", en: "Buffet only" },
    ],
  },
  {
    group: "photo", labelAr: "تصوير", labelEn: "Photography",
    options: [
      { value: "photo_only", ar: "صور فقط", en: "Photos only" },
      { value: "photo_video_hall", ar: "صور وفيديو للقاعة", en: "Photo & video (hall)" },
      { value: "cinematic_full", ar: "من البيت للزفة للقاعة", en: "Home → zaffa → hall" },
    ],
  },
  {
    group: "mood", labelAr: "أجواء", labelEn: "Overall mood",
    options: [
      { value: "classic", ar: "راقي ومميز", en: "Classic & grand" },
      { value: "modern", ar: "مودرن وسادة", en: "Modern & simple" },
      { value: "heritage", ar: "بسيط ويواجه", en: "Heritage" },
    ],
  },
];

const GROUPS = VISION_GROUPS;

interface Props {
  eventType: EventTypeKey | "";
  path: VisionPath;
  setPath: (p: VisionPath) => void;
  vision: string;
  setVision: (v: string) => void;
  blocks: VisionBlocks;
  setBlock: (g: VisionBlockGroup, v: string | null) => void;
  visionRefs: VisionRef[];
  setVisionRefs: (r: VisionRef[]) => void;
  /** Shown when a decor service is picked: how the customer wants the decor (R8). */
  hasDecor?: boolean; decorMode?: DecorMode | ""; setDecorMode?: (m: DecorMode) => void;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const StepVisionPaths = ({
  eventType, path, setPath, vision, setVision, blocks, setBlock, visionRefs, setVisionRefs, hasDecor, decorMode = "", setDecorMode,
}: Props) => {
  const { ar, tx } = usePt(); const k = ar ? 0 : 1;
  const [more, setMore] = useState(() => visionRefs.length > 0 || Object.values(blocks).some(Boolean));
  const area = useRef<HTMLTextAreaElement>(null);
  const sep = ar ? "، " : ", ";
  // each occasion has its own example (the model's VZ_PH)
  const ghost = PROFILES[eventType || "wedding"].ph[k];
  const tell = tx(PT.tell, { x: yours(eventType)[k] });
  // a tap adds the idea to the text, a second tap takes it out
  const idea = (v: string) => {
    setVision(vision.includes(v)
      ? vision.replace(new RegExp(`([،,]\\s*)?${escapeRe(v)}`), "").replace(/^[،,]\s*/, "").trim()
      : (vision.trim() ? vision.trim() + sep : "") + v);
    area.current?.focus({ preventScroll: true });
  };

  const card = (p: VisionPath, Icon: typeof Users, title: string, sub: string, soon?: boolean) => {
    const off = soon && !PLANNER.selfPathOpen;
    const showSoon = soon && !PLANNER.selfPathOpen;
    return (
      <button
        type="button"
        onClick={() => setPath(p)}
        aria-pressed={path === p}
        disabled={off}
        className={cn(
          "jx-path rounded-2xl border p-4 text-start transition-all duration-500",
          path === p ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
          off && "is-soon",
        )}
      >
        <span className="grid h-10 w-10 place-items-center rounded-full border border-primary/30 text-primary">
          <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
        </span>
        {showSoon ? (
          <span className="mt-3 flex items-center gap-2">
            <span className="font-arabic text-base font-semibold text-foreground">{title}</span>
            <span className="jx-soon rounded-full border px-2 py-0.5 font-arabic text-[10px] font-semibold">{tx(PT.soon)}</span>
          </span>
        ) : <span className="mt-3 block font-arabic text-base font-semibold text-foreground">{title}</span>}
        <span className="mt-1 block font-arabic text-[13px] text-foreground/65">{sub}</span>
      </button>
    );
  };

  return (
    <div className="wz-step">
      <StepHead i={2} title={tx(PT.s3)} sub={tx(PT.s3Sub)} />

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {card("team", Users, tx(PT.team), tx(PT.teamD))}
        {card("self", Hand, tx(PT.self), tx(PT.selfD), true)}
      </div>

      {hasDecor && setDecorMode && <DecorAsk mode={decorMode} setMode={setDecorMode} onRef={() => setMore(true)} />}

      {path === "team" && (
        <div className="mt-7 space-y-7">
          <div className="vz-card">
            <div className="vz-head"><span className="vz-k">{tx(PT.letter)}</span><h4>{tell}</h4><p>{tx(PT.tellD)}</p></div>
            <textarea ref={area} rows={6} value={vision} onChange={(e) => setVision(e.target.value)} placeholder={ghost} className="vz-ta" aria-label={tell} />
            <div className="vz-chips" role="group" aria-label={tx(PT.ideas)}>
              <small>{tx(PT.ideas)}</small>
              {(IDEAS[eventType || "wedding"] ?? IDEAS.wedding).map(p => { const v = p[k]; const on = vision.includes(v);
                return <button key={v} type="button" aria-pressed={on} onClick={() => idea(v)}>{on ? <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : "+"} {v}</button>; })}
            </div>
            <div className="vz-foot"><span className="vz-seal" aria-hidden="true" /><p><b>{tx(PT.reads)}</b>{tx(PT.readsD)}</p></div>
          </div>

          <div className="wz-more">
            <button type="button" role="switch" aria-checked={more} aria-labelledby="wz-more-t" onClick={() => setMore(!more)} className="wz-switch"><span /></button>
            <div><strong id="wz-more-t">{tx(PT.moreT)}</strong><small>{tx(PT.moreD)}</small></div>
          </div>

          {more && (
            <div className="space-y-7 wz-more-body">
              <VisionReferences refs={visionRefs} setRefs={setVisionRefs} />
              <div className="space-y-5">
                <h4 className="font-arabic text-base font-semibold text-foreground">{tx(PT.help)}</h4>
                {GROUPS.map((g) => (
                  <div key={g.group} className="space-y-2">
                    <span className="font-arabic text-xs font-medium text-foreground/60">{ar ? g.labelAr : g.labelEn}</span>
                    <div className="flex flex-wrap gap-2">
                      {g.options.map((o) => {
                        const active = blocks[g.group] === o.value;
                        return (
                          <button
                            key={o.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setBlock(g.group, active ? null : o.value)}
                            className={cn(
                              "jx-opt min-h-[44px] rounded-full border px-4 py-2 font-arabic text-[13px] transition-all duration-500",
                              active ? "is-on border-primary bg-primary text-primary-foreground" : "border-primary/30 text-foreground/80 hover:border-primary/60",
                            )}
                          >
                            {ar ? o.ar : o.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
