import type { MotifKind } from "@/lib/invitations/templates";

/** Decorative SVG ornament per template motif (draws in currentColor). */
export const Motif = ({ kind, className = "" }: { kind: MotifKind; className?: string }) => {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round" as const };
  switch (kind) {
    case "feather":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M10 30 Q60 -5 110 30 M30 22 l-6 8 M45 15 l-5 10 M60 12 v12 M75 15 l5 10 M90 22 l6 8" /></svg>;
    case "monogram":
    case "gold-trim":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M5 20 H45 M75 20 H115" /><circle {...common} cx="60" cy="20" r="13" /><circle {...common} cx="60" cy="20" r="9" /><path {...common} d="M45 20 l5 -4 l5 4 l-5 4z M65 20 l5 -4 l5 4 l-5 4z" /></svg>;
    case "lines":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M0 14 H120 M0 20 H120 M0 26 H120" /></svg>;
    case "ribbon":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M60 20 C40 0 30 10 40 20 C30 30 40 40 60 20 C80 0 90 10 80 20 C90 30 80 40 60 20 M55 22 L45 38 M65 22 L75 38" /></svg>;
    case "keyhole":
      return <svg viewBox="0 0 120 40" className={className}><circle {...common} cx="60" cy="15" r="7" /><path {...common} d="M56 20 L53 34 H67 L64 20 M10 20 H40 M80 20 H110" /></svg>;
    case "crystal":
    case "stars":
      return <svg viewBox="0 0 120 40" className={className}>{[20, 60, 100].map((x, i) => <path key={x} {...common} className="iv-twinkle" style={{ animationDelay: `${i * .6}s` }} d={`M${x} 6 L${x + 3} 17 L${x + 14} 20 L${x + 3} 23 L${x} 34 L${x - 3} 23 L${x - 14} 20 L${x - 3} 17 Z`} />)}</svg>;
    case "lace":
    case "embroidery":
      return <svg viewBox="0 0 120 40" className={className}>{Array.from({ length: 9 }).map((_, i) => <circle key={i} {...common} cx={12 + i * 12} cy="20" r={i % 2 ? 4 : 6} />)}<path {...common} d="M6 30 Q60 40 114 30" /></svg>;
    case "hearts":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M60 32 C40 18 48 6 60 14 C72 6 80 18 60 32 M25 26 C17 20 20 14 25 17 C30 14 33 20 25 26 M95 26 C87 20 90 14 95 17 C100 14 103 20 95 26" /></svg>;
    case "candles":
      return <svg viewBox="0 0 120 40" className={className}>{[40, 60, 80].map((x) => <g key={x}><rect {...common} x={x - 3} y="18" width="6" height="20" /><path className="iv-flicker" fill="currentColor" d={`M${x} 6 C${x + 4} 11 ${x + 3} 16 ${x} 16 C${x - 3} 16 ${x - 4} 11 ${x} 6`} /></g>)}</svg>;
    case "pearls":
      return <svg viewBox="0 0 120 40" className={className}>{Array.from({ length: 11 }).map((_, i) => <circle key={i} fill="currentColor" opacity=".8" cx={10 + i * 10} cy={20 + Math.sin(i / 1.6) * 8} r="3" />)}</svg>;
    case "flowers":
      return <svg viewBox="0 0 120 40" className={className}>{[30, 60, 90].map((x) => <g key={x}>{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} {...common} cx={x} cy="13" rx="4" ry="8" transform={`rotate(${a} ${x} 20)`} />)}<circle fill="currentColor" cx={x} cy="20" r="2.5" /></g>)}</svg>;
    case "butterflies":
      return <svg viewBox="0 0 120 40" className={className}><g className="iv-float"><path {...common} d="M60 20 C45 5 38 18 52 22 C40 30 52 36 60 22 C68 36 80 30 68 22 C82 18 75 5 60 20 Z" /></g><circle fill="currentColor" className="iv-twinkle" cx="20" cy="12" r="1.5" /><circle fill="currentColor" className="iv-twinkle" style={{ animationDelay: "1s" }} cx="100" cy="28" r="1.5" /></svg>;
    case "najdi":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M0 32 L10 20 L20 32 L30 20 L40 32 L50 20 L60 8 L70 20 L80 32 L90 20 L100 32 L110 20 L120 32" /><path {...common} d="M55 32 V22 H65 V32" /></svg>;
    case "sadu":
      return <svg viewBox="0 0 120 40" className={className}><path {...common} d="M0 8 H120 M0 32 H120" />{Array.from({ length: 10 }).map((_, i) => <path key={i} fill="currentColor" d={`M${6 + i * 12} 20 l6 -8 l6 8 l-6 8z`} opacity={i % 2 ? .45 : .9} />)}</svg>;
  }
};
