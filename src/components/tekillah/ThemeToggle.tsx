import { forwardRef, type ButtonHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/lib/theme";

/** The round light/dark button that sits beside the language button in every header: sun in light, moon in dark. */
export const ThemeToggle = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(({ className = "", ...rest }, ref) => {
  const { i18n } = useTranslation();
  const { dark, toggle } = useTheme();
  const label = i18n.language?.startsWith("ar") ? "الوضع الليلي" : "Dark mode";
  return (
    <button ref={ref} type="button" {...rest} className={`tk-theme ${className}`} aria-label={label} title={label} aria-pressed={dark} onClick={toggle}>
      {dark
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>}
    </button>
  );
});
ThemeToggle.displayName = "ThemeToggle";
