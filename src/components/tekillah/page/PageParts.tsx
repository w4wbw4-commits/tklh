import { lazy, Suspense, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/tekillah/Navbar";
import { ScrollProgress } from "@/components/tekillah/ScrollProgress";
import "@/styles/home.css";
import "@/styles/pages.css";

const Footer = lazy(() => import("@/components/tekillah/Footer").then((m) => ({ default: m.Footer })));

/** Arabic or English, by the site language. */
export function usePageLang() {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar") ?? true;
  return { ar, tx: (a: string, e: string) => (ar ? a : e) };
}

/** Shell of every inner customer page: the homepage's tokens, header and footer. */
export function PageShell({ children }: { children: ReactNode }) {
  const { ar } = usePageLang();
  return (
    <main className="customer-home tk-page min-h-screen bg-background" dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"}>
      <ScrollProgress />
      <Navbar />
      {children}
      <Suspense fallback={<div style={{ minHeight: "30vh" }} aria-hidden />}>
        <Footer />
      </Suspense>
    </main>
  );
}

/** Page opening in the homepage rhythm: small kicker, title, one-line lead, then the buttons. */
export function PageHero({ kicker, title, lead, mark, compact, children }: { kicker?: string; title: ReactNode; lead?: ReactNode; mark?: boolean; compact?: boolean; children?: ReactNode }) {
  return (
    <section className={`tkpg-hero${compact ? " compact" : ""}`} data-navbar-theme="light">
      <div className="tkpg-hero-in">
        {mark && <i className="tkpg-mark" aria-hidden />}
        {kicker && <span className="tkpg-kick">{kicker}</span>}
        <h1 className="font-display">{title}</h1>
        {lead && <p className="font-tagline">{lead}</p>}
        {children && <div className="tkpg-acts">{children}</div>}
      </div>
    </section>
  );
}

export function PageSection({ id, kicker, title, lead, alt, children }: { id?: string; kicker?: string; title?: ReactNode; lead?: ReactNode; alt?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`tkpg-sec${alt ? " home-section-alt" : ""}`} data-navbar-theme="light">
      <div className="home-shell">
        {title && (
          <header className="tkpg-head">
            {kicker && <span className="tkpg-kick">{kicker}</span>}
            <h2 className="font-display">{title}</h2>
            {lead && <p>{lead}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

/** The page's main button (same as the homepage's), or its quiet partner with `ghost`. */
export function PageCta({ to, ghost, children }: { to: string; ghost?: boolean; children: ReactNode }) {
  const { ar } = usePageLang();
  const Arrow = ar ? ArrowLeft : ArrowRight;
  return (
    <Link to={to} className={ghost ? "tkpg-cta ghost" : "home-cta tkpg-cta"}>
      <span>{children}</span>
      {!ghost && <Arrow aria-hidden />}
    </Link>
  );
}
