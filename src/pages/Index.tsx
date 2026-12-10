import React, { lazy, Suspense, useEffect } from "react";
import { scrollToHashSection } from "@/lib/scrollToSection";
import { prefetchWhenIdle } from "@/lib/prefetch";
import { Link, useLocation } from "react-router-dom";

import { Navbar } from "@/components/tekillah/Navbar";
import { Hero } from "@/components/tekillah/Hero";
import { ScrollProgress } from "@/components/tekillah/ScrollProgress";
import { LazyVisible } from "@/components/tekillah/LazyVisible";
import { WhatsAppFab } from "@/components/tekillah/WhatsAppFab";
import { SEO } from "@/components/SEO";
import "@/styles/home.css";
import "@/styles/replica.css";
import "@/styles/replica-extra.css";
import { HomeHeader } from "@/components/tekillah/replica/HomeHeader";
import { HomeHero } from "@/components/tekillah/replica/HomeHero";
import { HomeWhy } from "@/components/tekillah/replica/HomeWhy";
import { HomeSoon } from "@/components/tekillah/replica/HomeSoon";
import { HomeMessage } from "@/components/tekillah/replica/HomeMessage";
import { HomeFooter } from "@/components/tekillah/replica/HomeFooter";
import { ReplicaDefs, useFlowReveals } from "@/components/tekillah/replica/parts";
import { useTranslation } from "react-i18next";
import { PackagesStage } from "@/components/tekillah/packages/PackagesStage";
import { ServicesSection } from "@/components/tekillah/store/ServicesSection";



// Below-the-fold sections — code-split so the Hero paints fast on mobile.
// React.lazy turns each into its own chunk; Suspense renders a skeleton-height
// placeholder so the page layout doesn't jump while the chunk fetches.
//
// `lazyWithRetry` guards against stale chunk hashes after a redeploy: if the
// browser has an old index.html cached and tries to fetch a chunk that no
// longer exists, we hard-reload once so the user gets the fresh manifest.
const lazyWithRetry = <T extends { default: React.ComponentType<any> }>(
  factory: () => Promise<T>,
) =>
  lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      const reloaded = sessionStorage.getItem("chunk-reload") === "1";
      if (!reloaded) {
        sessionStorage.setItem("chunk-reload", "1");
        window.location.reload();
        // Return a never-resolving promise so Suspense keeps the fallback
        // visible until the reload actually happens.
        return new Promise<T>(() => {});
      }
      throw err;
    }
  });

const ProblemSolutionAbout = lazyWithRetry(() =>
  import("@/components/tekillah/ProblemSolutionAbout").then((m) => ({ default: m.ProblemSolutionAbout })),
);
const OccasionsSection = lazyWithRetry(() =>
  import("@/components/tekillah/OccasionsSection").then((m) => ({ default: m.OccasionsSection })),
);
const UpcomingFeatures = lazyWithRetry(() =>
  import("@/components/tekillah/UpcomingFeatures").then((m) => ({ default: m.UpcomingFeatures })),
);

const Mission = lazyWithRetry(() =>
  import("@/components/tekillah/Mission").then((m) => ({ default: m.Mission })),
);
const Footer = lazyWithRetry(() =>
  import("@/components/tekillah/Footer").then((m) => ({ default: m.Footer })),
);


// Reserves vertical space so lazy-loaded sections don't cause layout shift.
const SectionSkeleton = React.forwardRef<HTMLDivElement, { minHeight?: string }>(
  ({ minHeight = "40vh" }, ref) => (
    <div ref={ref} style={{ minHeight }} className="mx-auto flex w-full max-w-5xl items-center justify-center px-6 py-10" role="status" aria-label="جارٍ التحميل">
      <div className="h-full w-full animate-pulse rounded-3xl bg-muted/40" style={{ minHeight }} />
    </div>
  ),
);
SectionSkeleton.displayName = "SectionSkeleton";

const Index = () => {
  // Links such as /#tklh-packages land on their section, clear of the header.
  const { hash, key } = useLocation();
  useEffect(() => { if (hash) scrollToHashSection(); }, [hash, key]);
  const { i18n } = useTranslation(); useFlowReveals(i18n.language);
  // R7: once the homepage is idle, the planner and the store load in the background.
  useEffect(() => prefetchWhenIdle(), []);
  return (
    <main className="customer-home r1 min-h-screen bg-background">
      <SEO
        title="خطط لزواجك ومناسباتك واحجزها في مكان واحد"
        description="تِكله — منصه تسهل وتسرع لك هم الزواج والملكة والمناسبات في مكان واحد ، بدون حوسة المشاوير . حنا لك تِكله !"
        canonical="https://tklh.sa/"
      />
      {/* Replica R1: the approved final model, section by section. Earlier sections stay in the code, unused. */}
      <ReplicaDefs />
      <HomeHeader />
      <HomeHero />
      <PackagesStage replica />
      <HomeWhy />
      <ServicesSection />
      <HomeSoon />
      <HomeMessage />
      <HomeFooter />
      <WhatsAppFab />
    </main>
  );
};

export default Index;
