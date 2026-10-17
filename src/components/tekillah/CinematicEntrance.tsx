import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useTransform, type MotionValue } from "framer-motion";
import f01 from "@/assets/cinematic/f01.webp";
import f02 from "@/assets/cinematic/f02.webp";
import f03 from "@/assets/cinematic/f03.webp";
import f04 from "@/assets/cinematic/f04.webp";
import bgPlate from "@/assets/cinematic/bg.webp";
import fabricLayer from "@/assets/cinematic/fabric.webp";
import chairLayer from "@/assets/cinematic/chair.webp";
import logo from "@/assets/cinematic/logo.webp";
import "@/styles/cinematic.css";

/**
 * Scroll-driven cinematic entrance (isolated). A tall section with a pinned
 * viewport; scroll progress 0→1 drives every layer, so reverse scroll plays
 * it backward. When the section ends the real homepage scrolls in beneath.
 */
const SKIP_KEY = "tklh-intro-skipped";

const Layer = ({ src, style }: { src: string; style?: Record<string, MotionValue<number> | number> }) => (
  <motion.div className="cine-layer" style={{ backgroundImage: `url(${src})`, ...style }} aria-hidden />
);

export const CinematicEntrance = () => {
  const ref = useRef<HTMLElement>(null);
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === "undefined") return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    return sessionStorage.getItem(SKIP_KEY) !== "1";
  });

  // Progress measured directly from the section's position (robust on iOS
  // Safari and independent of layout shifts from lazy sections below).
  const p = useMotionValue(0);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      p.set(span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled, p]);

  // Stage A — entrance through the arches (0–30%)
  const a1Op = useTransform(p, [0, 0.12, 0.16], [1, 1, 0]);
  const a1Sc = useTransform(p, [0, 0.16], [1, 1.35]);
  const a2Op = useTransform(p, [0.12, 0.16, 0.26, 0.3], [0, 1, 1, 0]);
  const a2Sc = useTransform(p, [0.12, 0.3], [1, 1.3]);
  const a3Op = useTransform(p, [0.26, 0.3, 0.4, 0.46], [0, 1, 1, 0]);
  const a3Sc = useTransform(p, [0.26, 0.46], [1, 1.22]);
  // Stage B — chair arrival (30–65%): the approved frame, then depth layers
  const f4Op = useTransform(p, [0.4, 0.46, 0.5, 0.52], [0, 1, 1, 0]);
  const compOp = useTransform(p, [0.48, 0.52], [0, 1]);
  // Stage C — pullback (65–82%): layers recede at different rates
  const bgSc = useTransform(p, [0.46, 0.65, 0.82], [1, 1.14, 1], { ease: easeInOut });
  const fabSc = useTransform(p, [0.46, 0.65, 0.82], [1, 1.32, 1], { ease: easeInOut });
  const chSc = useTransform(p, [0.46, 0.65, 0.82], [1, 1.55, 0.93], { ease: easeInOut });
  // Stage D — beige + original logo (82–94%)
  const beigeOp = useTransform(p, [0.82, 0.87], [0, 1]);
  const logoOp = useTransform(p, [0.86, 0.91, 0.95, 0.99], [0, 1, 1, 0]);
  const logoSc = useTransform(p, [0.86, 0.92], [0.96, 1]);
  const hintOp = useTransform(p, [0, 0.04], [1, 0]);
  const skipOp = useTransform(p, [0.9, 0.97], [1, 0]);

  useEffect(() => {
    if (!enabled) return;
    // Preload all layers so scrubbing never waits on the network.
    [f02, f03, f04, bgPlate, fabricLayer, chairLayer, logo].forEach((s) => {
      const i = new Image();
      i.src = s;
    });
  }, [enabled]);

  if (!enabled) return null;

  const skip = () => {
    sessionStorage.setItem(SKIP_KEY, "1");
    const el = ref.current;
    // Land exactly where the homepage begins, then drop the intro section
    // and compensate its height so nothing jumps.
    const end = el ? el.offsetTop + el.offsetHeight : 0;
    window.scrollTo({ top: end, behavior: "auto" });
    setEnabled(false);
    setTimeout(() => window.scrollTo({ top: 0, behavior: "auto" }), 0);
  };

  return (
    <section ref={ref} className="cine-root" aria-label="TKLH">
      <div className="cine-sticky">
        <Layer src={f01} style={{ opacity: a1Op, scale: a1Sc }} />
        <Layer src={f02} style={{ opacity: a2Op, scale: a2Sc }} />
        <Layer src={f03} style={{ opacity: a3Op, scale: a3Sc }} />
        <motion.div className="cine-layer-group" style={{ opacity: compOp }}>
          <Layer src={bgPlate} style={{ scale: bgSc }} />
          <Layer src={fabricLayer} style={{ scale: fabSc }} />
          <Layer src={chairLayer} style={{ scale: chSc }} />
        </motion.div>
        <Layer src={f04} style={{ opacity: f4Op, scale: bgSc }} />
        <motion.div className="cine-beige" style={{ opacity: beigeOp }} aria-hidden />
        <motion.img
          src={logo}
          alt="TKLH تِكله"
          className="cine-logo"
          style={{ opacity: logoOp, scale: logoSc }}
          draggable={false}
        />
        <motion.div className="cine-hint" style={{ opacity: hintOp }} aria-hidden>
          <span />
        </motion.div>
        <motion.button type="button" onClick={skip} className="cine-skip" style={{ opacity: skipOp }}>
          Skip Intro · تخطي
        </motion.button>
      </div>
    </section>
  );
};

function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
