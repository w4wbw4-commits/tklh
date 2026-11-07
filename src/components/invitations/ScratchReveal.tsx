import { useEffect, useRef, useState, type ReactNode } from "react";

/** Velvet layer the guest brushes away with a finger to reveal the date. */
export const ScratchReveal = ({ color, children }: { color: string; children: ReactNode }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  const drawing = useRef(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.width = r.width * 2; c.height = r.height * 2;
    const ctx = c.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, color); g.addColorStop(.5, color + "dd"); g.addColorStop(1, color);
    ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.font = `${26}px 'Thmanyah Sans', sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("امسح بإصبعك لكشف التاريخ", c.width / 2, c.height / 2 + 8);
  }, [color]);

  const scratch = (e: React.PointerEvent) => {
    if (!drawing.current || done) return;
    const c = ref.current!; const r = c.getBoundingClientRect();
    const ctx = c.getContext("2d")!;
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc((e.clientX - r.left) * 2, (e.clientY - r.top) * 2, 44, 0, Math.PI * 2);
    ctx.fill();
  };
  const check = () => {
    drawing.current = false;
    const c = ref.current; if (!c || done) return;
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    for (let i = 3; i < data.length; i += 64) if (data[i] === 0) clear++;
    if (clear / (data.length / 64) > 0.4) setDone(true);
  };

  return (
    <div className="relative">
      {children}
      {!done && (
        <canvas
          ref={ref}
          className="absolute inset-0 h-full w-full touch-none rounded-2xl transition-opacity"
          onPointerDown={(e) => { drawing.current = true; scratch(e); }}
          onPointerMove={scratch}
          onPointerUp={check}
          onPointerLeave={check}
          aria-hidden
        />
      )}
      {!done && (
        <button type="button" onClick={() => setDone(true)} className="mt-3 w-full text-xs underline iv-soft">
          اعرض التاريخ بدون مسح
        </button>
      )}
    </div>
  );
};
