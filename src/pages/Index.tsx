import React, { lazy, Suspense, useEffect } from "react";
import { scrollToHashSection } from "@/lib/scrollToSection";
import { Link, useLocation } from "react-router-dom";

import { Navbar } from "@/components/tekillah/Navbar";
import { Hero } from "@/components/tekillah/Hero";
import { ScrollProgress } from "@/components/tekillah/ScrollProgress";
import { LazyVisible } from "@/components/tekillah/LazyVisible";
import { Preloader } from "@/components/tekillah/Preloader";
import { WhatsAppFab } from "@/components/tekillah/WhatsAppFab";
import { SEO } from "@/components/SEO";
import "@/styles/home.css";
import { PackagesStage } from "@/components/tekillah/packages/PackagesStage";
import { ProviderSearch } from "@/components/tekillah/packages/ProviderSearch";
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
  return (
    <main className="customer-home min-h-screen bg-background">
      <Preloader />
      <SEO
        title="خطط لزواجك ومناسباتك واحجزها في مكان واحد"
        description="تِكله — منصه تسهل وتسرع لك هم الزواج والملكة والمناسبات في مكان واحد ، بدون حوسة المشاوير . حنا لك تِكله !"
        canonical="https://tklh.sa/"
      />
      <ScrollProgress />
      <Navbar />
      <Hero />
      <PackagesStage />
      <ServicesSection />


      <LazyVisible minHeight="50vh" fallback={<SectionSkeleton minHeight="50vh" />}>
        <Suspense fallback={<SectionSkeleton minHeight="50vh" />}>
          <ProblemSolutionAbout />
        </Suspense>
      </LazyVisible>


      <LazyVisible minHeight="60vh" fallback={<SectionSkeleton minHeight="60vh" />}>
        <Suspense fallback={<SectionSkeleton minHeight="60vh" />}>
          <OccasionsSection />
        </Suspense>
      </LazyVisible>
      <ProviderSearch />
      <LazyVisible minHeight="50vh" fallback={<SectionSkeleton minHeight="50vh" />}>
        <Suspense fallback={<SectionSkeleton minHeight="50vh" />}>
          <UpcomingFeatures />
        </Suspense>
      </LazyVisible>


      <LazyVisible minHeight="40vh" fallback={<SectionSkeleton minHeight="40vh" />}>
        <Suspense fallback={<SectionSkeleton minHeight="40vh" />}>
          <Mission />
        </Suspense>
      </LazyVisible>
      <LazyVisible minHeight="30vh" fallback={<SectionSkeleton minHeight="30vh" />}>
        <Suspense fallback={<SectionSkeleton minHeight="30vh" />}>
          <Footer />
        </Suspense>
      </LazyVisible>
      <WhatsAppFab />
    </main>
  );
};

export default Index;
