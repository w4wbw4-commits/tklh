import { useEffect, useState, type ComponentType } from "react";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { Logo } from "./Logo";
import { SEO } from "@/components/SEO";
import "@/styles/sign.css";

interface LegalSection {
  title: string;
  body: string;
}

interface LegalPageProps {
  /** Kept for callers; the page now opens with the official chair mark. */
  icon?: ComponentType<{ className?: string }>;
  title: string;
  intro: string;
  sections: LegalSection[];
  canonical?: string;
}

/** Legal pages: one readable column with a table of contents. The wording comes untouched from the locale files. */
export const LegalPage = ({ title, intro, sections, canonical }: LegalPageProps) => {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");
  const PrevIcon = isAr ? ArrowRight : ArrowLeft;
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    document.title = `${title} · TKLH`;
  }, [title]);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scrollTop = () => window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
  const jump = (e: React.MouseEvent, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  };

  return (
    <div className="tk-legal" dir={isAr ? "rtl" : "ltr"}>
      <SEO title={`${title} | TKLH`} description={intro?.slice(0, 155) || title} canonical={canonical} />
      <div className="tklg-top">
        <div>
          <Logo />
          <div className="tksn-acts">
            <ThemeToggle />
            <Link to="/" className="tksn-home">
              <PrevIcon aria-hidden="true" /> {t("common.backToHome")}
            </Link>
          </div>
        </div>
      </div>

      <main className="tklg-main">
        <div className="tklg-head">
          <i className="tklg-mark" aria-hidden="true" />
          <h1>{title}</h1>
          <p className="tklg-date">{t("terms.lastUpdated", { date: isAr ? "أبريل 2026" : "April 2026" })}</p>
        </div>

        <div className="tklg-grid">
          <nav className="tklg-toc" aria-label={isAr ? "المحتويات" : "Contents"}>
            <h2>{isAr ? "المحتويات" : "Contents"}</h2>
            <ol>
              {sections.map((s, i) => (
                <li key={i}>
                  <a href={`#legal-${i + 1}`} onClick={(e) => jump(e, `legal-${i + 1}`)}>{s.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="tklg-body">
            <p className="tklg-intro">{intro}</p>
            {sections.map((s, i) => (
              <section key={i} id={`legal-${i + 1}`} tabIndex={-1}>
                <h2>{s.title}</h2>
                <p>{s.body}</p>
              </section>
            ))}

            <div className="tklg-acts">
              <Link to="/" className="tklg-btn">
                <PrevIcon aria-hidden="true" />
                {t("common.backToHome")}
              </Link>
              <button type="button" onClick={scrollTop} className="tklg-btn">
                <ArrowUp aria-hidden="true" />
                {t("common.backToTop")}
              </button>
            </div>
          </article>
        </div>
      </main>

      {showTop && (
        <button type="button" onClick={scrollTop} aria-label={t("common.backToTop")} className="tklg-up">
          <ArrowUp aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
