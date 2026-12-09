import { L } from "@/i18n/bilingual";
import { motion } from "framer-motion";
import lightLogo from "/tklh-logo-light-s.webp";

/**
 * Brand Logo — official TKLH / تِكله lockup (Arabic wordmark + Latin "Tklh"
 * + chair mark) rendered as a single image so every surface uses the exact
 * approved typography, color, and spacing.
 *
 * Tone:
 * - `olive` (default) — the artwork is used as a mask and filled with
 *   `hsl(var(--primary))`, i.e. the identity olive green (#163726). Used on
 *   every light (cream) surface so the mark is always the exact brand color
 *   instead of a baked-in hex that can drift from the tokens.
 * - `sage` — the light artwork as-is (#A7CAA1). Used on dark velvet-green
 *   surfaces (top bar, side sheet, footer, partner portal, splash) where an
 *   olive fill would disappear into the background.
 *
 * `variant` is kept for existing call sites: `light` = the light mark for dark
 * backgrounds (sage), `dark` = the dark mark for light backgrounds (olive).
 */
type Tone = "olive" | "sage";

/** Shared hook so callers can size the mark without knowing its element. */
const MARK = "logo-mark";

/** Official lockup canvas — keeps the masked box at the artwork's ratio. */
const LOGO_ASPECT = "1920 / 955";

const maskStyle: React.CSSProperties = {
  maskImage: `url(${lightLogo})`,
  WebkitMaskImage: `url(${lightLogo})`,
  maskSize: "contain",
  WebkitMaskSize: "contain",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
  maskPosition: "center",
  WebkitMaskPosition: "center",
  aspectRatio: LOGO_ASPECT,
};

export const Logo = ({
  className = "",
  tone,
  variant,
}: {
  className?: string;
  tone?: Tone;
  variant?: "light" | "dark";
}) => {
  const resolvedTone: Tone =
    tone ?? (variant === "light" ? "sage" : variant === "dark" ? "olive" : "olive");

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-flex items-center leading-none ${className}`}
      aria-label={L("تِكله", "TKLH")}
    >
      {resolvedTone === "olive" ? (
        <span
          role="img"
          aria-label={L("تِكله", "TKLH")}
          className={`${MARK} inline-block h-8 w-auto select-none bg-primary dark:bg-foreground sm:h-9`}
          style={maskStyle}
        />
      ) : (
        <img
          src={lightLogo}
          alt={L("تِكله", "TKLH")}
          width={480}
          height={239}
          decoding="async"
          className={`${MARK} h-8 w-auto object-contain select-none sm:h-9`}
          draggable={false}
        />
      )}
    </motion.div>
  );
};
