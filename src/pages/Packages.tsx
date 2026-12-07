import { useTranslation } from "react-i18next";
import { SEO } from "@/components/SEO";
import { PageHero, PageShell } from "@/components/tekillah/page/PageParts";
import { PackagesStage } from "@/components/tekillah/packages/PackagesStage";

/** /packages: the homepage's package cards and window, priced from the approved price file only. */
const Packages = () => {
  const { t } = useTranslation();
  return (
    <PageShell>
      <SEO
        title="باقات تِكله — اختر باقتك واحجز بضغطة"
        description="باقات منسّقة من فريق تِكله بأسعار واضحة وضمان أكيد. اختر الباقة المناسبة لمناسبتك واحجز فوراً."
        canonical="https://tklh.sa/packages"
      />
      <PageHero compact title={t("platformPackages.sectionKicker")} />
      <PackagesStage />
    </PageShell>
  );
};

export default Packages;
