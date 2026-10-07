import { motion, useScroll, useTransform, type Variants } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Logo } from "./Logo";
import nightHall from "@/assets/hero-night-hall.jpg";

// ---------------------------------------------------------------------------
// Hero — cinematic night opening. A warm, chandelier-lit hall slowly pushes
// in behind olive/gold grading, gold dust drifts, and the existing copy sits
// on top with two CTAs. All text comes from the same i18n keys as before.
// ---------------------------------------------------------------------------

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.35 } },
};
const rise: Variants = {
  hidden: { opacity: 0, y: 26, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 1, ease: [0.22, 1, 0.36, 1] } },
};

export const Hero = () => {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language === "ar";
  const Arrow = isAr ? ArrowLeft : ArrowRight;
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const fgY = useTransform(scrollYProgress, [0, 1], ["0%", "-12%"]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  const words = t("hero.rotating", { returnObjects: true }) as string[];
  const [wordIndex, setWordIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setWordIndex((n) => (n + 1) % words.length), 2200);
    return () => clearInterval(id);
  }, [words.length]);
  const word = words[wordIndex % words.length];

  const dust = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: (i * 37) % 100,
        top: (i * 53) % 100,
        size: 1.5 + ((i * 7) % 3),
        dur: 9 + ((i * 5) % 9),
        delay: (i * 0.7) % 6,
      })),
    [],
  );

  return (
    <section
      ref={ref}
      id="home"
      data-navbar-theme="dark"
      dir={isAr ? "rtl" : "ltr"}
      lang={i18n.language}
      className="hero-night relative w-full overflow-hidden"
    >
      {/* Scene */}
      <motion.div style={{ y: bgY }} className="absolute inset-0 -z-0">
        <motion.img
          src={nightHall}
          alt={t("hero.imgAlt")}
          width={1920}
          height={1088}
          fetchPriority="high"
          initial={{ scale: 1.18, opacity: 0 }}
          animate={{ scale: 1.04, opacity: 1 }}
          transition={{ duration: 3.2, ease: [0.22, 1, 0.36, 1] }}
          className="h-full w-full object-cover"
        />
      </motion.div>
      <div className="hero-night-grade pointer-events-none absolute inset-0" aria-hidden />

      {/* Gold dust */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {dust.map((d, i) => (
          <span
            key={i}
            className="hero-dust"
            style={{
              left: `${d.left}%`,
              top: `${d.top}%`,
              width: d.size,
              height: d.size,
              animationDuration: `${d.dur}s`,
              animationDelay: `${d.delay}s`,
            }}
          />
        ))}
      </div>

      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        style={{ y: fgY, opacity: fade }}
        className="relative z-10 mx-auto flex min-h-[100svh] max-w-4xl flex-col items-center justify-center px-5 pb-16 pt-28 text-center sm:px-8"
      >
        <motion.div variants={rise}>
          <Logo tone="sage" className="[&_.logo-mark]:!h-20 sm:[&_.logo-mark]:!h-24 lg:[&_.logo-mark]:!h-28" />
        </motion.div>

        <motion.div variants={rise} className="mt-6 flex flex-wrap items-baseline justify-center gap-x-2 sm:gap-x-3">
          <span className="font-display text-lg font-bold hero-gold sm:text-xl md:text-2xl">{t("hero.forPrefix")}</span>
          <span className="relative inline-flex flex-col items-center pb-1">
            <span className="relative flex h-[2.35rem] items-center overflow-hidden sm:h-[2.9rem] md:h-[3.4rem]">
              <motion.span
                key={word}
                initial={{ y: "45%", opacity: 0 }}
                animate={{ y: "0%", opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="font-display block whitespace-nowrap text-2xl font-bold leading-none hero-cream sm:text-3xl md:text-4xl"
              >
                {word}
              </motion.span>
            </span>
            <span className="hero-gold-line mt-1 block h-px w-full" aria-hidden />
          </span>
        </motion.div>

        <motion.h1
          variants={rise}
          className="home-hero-title font-display mt-7 whitespace-pre-line hero-cream"
          style={{ maxWidth: "20ch", marginInline: "auto", textWrap: "balance", paddingBlock: "0.08em" }}
        >
          {t("hero.slogan")}
        </motion.h1>

        <motion.p
          variants={rise}
          className="home-hero-subtitle font-tagline mt-5 hero-muted"
          style={{ maxWidth: "44ch", marginInline: "auto", textWrap: "pretty" }}
        >
          {t("hero.subheadPrefix")} <span className="font-bold hero-gold">{t("hero.brand")}</span>{" "}
          {t("hero.subheadSuffix")}
        </motion.p>

        <motion.div variants={rise} className="mt-10 flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            href="/planner"
            className="hero-cta-primary group inline-flex w-3/4 items-center justify-center gap-2.5 rounded-full px-8 py-3.5 text-sm font-bold sm:w-auto sm:min-w-48 sm:text-base"
          >
            <span>{t("hero.ctaTitle")}</span>
            <Arrow className="h-4 w-4 transition-transform duration-500 group-hover:-translate-x-1" />
          </a>
          <a
            href="#tklh-packages"
            className="hero-cta-glass inline-flex w-3/4 items-center justify-center rounded-full px-8 py-3.5 text-sm font-bold sm:w-auto sm:min-w-48 sm:text-base"
          >
            {isAr ? "استكشف الباقات" : "Explore packages"}
          </a>
        </motion.div>

        <motion.div variants={rise} className="hero-scroll mt-14" aria-hidden>
          <span />
        </motion.div>
      </motion.div>
    </section>
  );
};
