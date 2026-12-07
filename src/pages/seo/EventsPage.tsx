import { Helmet } from "react-helmet-async";
import { PageShell } from "@/components/tekillah/page/PageParts";
import { OccasionBody } from "@/components/tekillah/page/OccasionBody";

export default function EventsPage() {
  const url = "https://tklh.sa/events";
  return (
    <PageShell>
      <Helmet>
        <title>تنسيق حفلات ومناسبات بالسعودية — تكله tklh.sa</title>
        <meta
          name="description"
          content="تكله (tklh.sa) لتنسيق الحفلات والمناسبات الخاصة: تخرج، أعياد ميلاد، حفلات شركات، استقبال مواليد، وفعاليات ترفيهية في الرياض وجدة والدمام."
        />
        <meta name="keywords" content="تنسيق حفلات, منسق حفلات الرياض, حفلات تخرج, أعياد ميلاد, تنظيم مناسبات, تكله, tklh" />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={url} />
        <meta property="og:title" content="تنسيق حفلات ومناسبات بالسعودية — تكله" />
        <meta property="og:description" content="تنسيق حفلات التخرج وأعياد الميلاد والمناسبات في الرياض وجدة والدمام." />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Service",
          "serviceType": "تنسيق حفلات",
          "name": "تنسيق حفلات ومناسبات",
          "url": url,
          "areaServed": { "@type": "Country", "name": "Saudi Arabia" },
          "provider": { "@type": "Organization", "name": "تكله | TKLH", "url": "https://tklh.sa/" },
          "description": "تنسيق حفلات التخرج، أعياد الميلاد، والمناسبات الخاصة بالكامل عبر تكله."
        })}</script>
      </Helmet>

      <OccasionBody page="events" />
    </PageShell>
  );
}
