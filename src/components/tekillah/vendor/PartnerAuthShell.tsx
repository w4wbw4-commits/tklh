import { L } from "@/i18n/bilingual";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { Logo } from "@/components/tekillah/Logo";
import { SEO } from "@/components/SEO";
import "@/styles/sign.css";

interface PartnerAuthShellProps {
  title: string;
  description: string;
  canonical: string;
  eyebrow: string;
  heading: string;
  sub?: string;
  /** Wider layout for the full application form. */
  wide?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Shared frame for the partner login / registration / password-reset screens.
 * Uses the existing TKLH identity (logo + chair, velvet green, warm cream) —
 * no new palette, no redesign.
 */
export const PartnerAuthShell = ({
  title, description, canonical, eyebrow, heading, sub, wide, children, footer,
}: PartnerAuthShellProps) => (
  <div className="tk-sign partner" dir={L("rtl", "ltr")}>
    <SEO title={title} description={description} canonical={canonical} />

    <header className="tksn-top">
      <Link to="/partner/login" className="flex items-center gap-2">
        <Logo />
      </Link>
      <div className="tksn-acts">
        <ThemeToggle />
        <Link to="/" className="tksn-home" aria-label={L("الرئيسية", "Home")}>
          <Home aria-hidden="true" />
          <span className="hidden sm:inline">{L("الرئيسية", "Home")}</span>
        </Link>
      </div>
    </header>

    <main className="tksn-main">
      <section className={`tksn-card${wide ? " wide" : ""}`}>
        <div className="tksn-head">
          <i className="tksn-mark" aria-hidden="true" />
          <span className="tksn-kick">{eyebrow}</span>
          <h1>{heading}</h1>
          {sub ? <p className="tksn-sub">{sub}</p> : null}
        </div>
        <div className="tksn-body">{children}</div>
      </section>

      {footer ? <div className="tksn-foot">{footer}</div> : null}
    </main>
  </div>
);

/** Saudi mobile field with a fixed +966 prefix — same look as the rest of TKLH. */
export const PhoneField = ({
  id, value, onChange, disabled,
}: { id: string; value: string; onChange: (v: string) => void; disabled?: boolean }) => (
  <div dir="ltr" className="flex items-center gap-2">
    <span className="grid h-12 shrink-0 place-items-center rounded-xl border border-border bg-muted/40 px-3 text-sm font-semibold text-foreground/70">
      +966
    </span>
    <input
      id={id}
      inputMode="numeric"
      autoComplete="tel"
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="5X XXX XXXX"
      className="h-12 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    />
  </div>
);
