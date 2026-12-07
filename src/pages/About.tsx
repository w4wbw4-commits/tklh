// ---------------------------------------------------------------------------
// /about — "عن منصة تِكله"
// Same opening and section rhythm as the homepage (PageParts); the chair mark
// comes from the official file only.
// ---------------------------------------------------------------------------
import { useTranslation } from "react-i18next";
import { CalendarCheck, LayoutDashboard, ShieldCheck, Check } from "lucide-react";
import { ProblemSolutionAbout } from "@/components/tekillah/ProblemSolutionAbout";
import { OccasionsSection } from "@/components/tekillah/OccasionsSection";
import { SEO } from "@/components/SEO";
import { PageCta, PageHero, PageSection, PageShell } from "@/components/tekillah/page/PageParts";

const FACILITY_ICONS = [CalendarCheck, LayoutDashboard, ShieldCheck] as const;

interface FacilityI18n { title: string; desc: string; points: string[] }

const About = () => {
  const { t } = useTranslation();
  const facilities = t("aboutPage.facilities", { returnObjects: true }) as FacilityI18n[];

  return (
    <PageShell>
      <SEO
        title={t("aboutPage.seoTitle")}
        description={t("aboutPage.seoDesc")}
        canonical="https://tklh.sa/about"
      />

      <PageHero
        mark
        kicker={t("aboutPage.heroBadge")}
        title={<>{t("aboutPage.heroTitlePart1")} {t("aboutPage.heroTitlePart2")}</>}
        lead={<>{t("aboutPage.heroIntro")} <b>{t("aboutPage.heroIntroHighlight")}</b></>}
      />

      {/* Speed / Behind story / Occasions (from home) */}
      <ProblemSolutionAbout />
      <OccasionsSection />

      <PageSection
        id="facilities"
        kicker={t("aboutPage.facilitiesBadge")}
        title={<>{t("aboutPage.facilitiesTitlePart1")} {t("aboutPage.facilitiesTitlePart2")}</>}
        lead={t("aboutPage.facilitiesSubtitle")}
      >
        <ul className="tkpg-cards">
          {facilities.map((f, i) => {
            const Icon = FACILITY_ICONS[i] ?? CalendarCheck;
            return (
              <li key={i} className="tkpg-card col">
                <i aria-hidden><Icon /></i>
                <h3 className="font-display">{f.title}</h3>
                <p>{f.desc}</p>
                <ul>
                  {f.points.map((pt, j) => (
                    <li key={j}><Check aria-hidden /><span>{pt}</span></li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>

        <div className="tkpg-end">
          <p className="font-display">{t("aboutPage.ctaTitle")}</p>
          <div className="tkpg-acts">
            <PageCta to="/planner">{t("aboutPage.ctaPlan")}</PageCta>
            <PageCta to="/packages" ghost>{t("aboutPage.ctaPackages")}</PageCta>
          </div>
        </div>
      </PageSection>
    </PageShell>
  );
};

export default About;
