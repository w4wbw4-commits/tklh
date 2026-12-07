import { Helmet } from "react-helmet-async";
import { PageShell } from "@/components/tekillah/page/PageParts";
import { OccasionBody } from "@/components/tekillah/page/OccasionBody";

export default function WeddingsPage() {
  const url = "https://tklh.sa/weddings";
  return (
    <PageShell>
      <Helmet>
        <title>تنسيق زواج وأعراس بالسعودية — تكله tklh.sa</title>
        <meta
          name="description"
          content="منصة تكله (tklh.sa) لتنسيق حفلات الزواج والأعراس في الرياض وجدة والدمام: كوش، قاعات، ضيافة، تصوير، ودعوات بأفضل الأسعار. احجز باقتك الآن."
        />
        <meta name="keywords" content="تنسيق زواج, تنسيق أعراس, منسق زواج, كوش زواج, قاعات أفراح, حفلات زواج الرياض, تنسيق زفاف جدة, تكله, tklh" />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={url} />
        <meta property="og:title" content="تنسيق زواج وأعراس بالسعودية — تكله" />
        <meta property="og:description" content="منصة تكله لتنسيق حفلات الزواج: كوش، قاعات، ضيافة، تصوير، ودعوات." />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Service",
          "serviceType": "تنسيق زواج",
          "name": "تنسيق حفلات الزواج والأعراس",
          "url": url,
          "areaServed": { "@type": "Country", "name": "Saudi Arabia" },
          "provider": { "@type": "Organization", "name": "تكله | TKLH", "url": "https://tklh.sa/" },
          "description": "تنسيق حفلات الزواج والأعراس في الرياض وجدة والدمام عبر منصة تكله: كوش، قاعات، ضيافة، تصوير، ودعوات."
        })}</script>
      </Helmet>

      <OccasionBody page="weddings" />
    </PageShell>
  );
}
