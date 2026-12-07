import { Check } from "lucide-react";
import { OCCASION_PAGES, type OccasionKey } from "@/design/pages";
import { PackagesStage } from "@/components/tekillah/packages/PackagesStage";
import { PageCta, PageHero, PageSection, usePageLang } from "./PageParts";

/** /weddings, /events and /conferences: one layout, each page's own existing wording. */
export function OccasionBody({ page }: { page: OccasionKey }) {
  const { tx } = usePageLang();
  const c = OCCASION_PAGES[page];
  return (
    <>
      <PageHero kicker={c.kicker} title={tx(...c.title)} lead={tx(...c.lead)}>
        <PageCta to="/">{tx(...c.cta)}</PageCta>
      </PageHero>
      <PageSection alt title={tx(...c.listTitle)}>
        <ul className="tkpg-cards">
          {c.items.map((it) => (
            <li key={it[0]} className="tkpg-card">
              <i aria-hidden><Check /></i>
              <span>{tx(...it)}</span>
            </li>
          ))}
        </ul>
      </PageSection>
      {page === "weddings" && <PackagesStage />}
      <PageSection title={tx(...c.whyTitle)}>
        <p className="tkpg-note">{tx(...c.why)}</p>
        <div className="tkpg-acts">
          <PageCta to="/" ghost>{tx(...c.cta)}</PageCta>
        </div>
      </PageSection>
    </>
  );
}
