import { Helmet } from "react-helmet-async";
import { PageShell } from "@/components/tekillah/page/PageParts";
import { OccasionBody } from "@/components/tekillah/page/OccasionBody";

export default function ConferencesPage() {
  const url = "https://tklh.sa/conferences";
  return (
    <PageShell>
      <Helmet>
        <title>إدارة وتنسيق مؤتمرات بالسعودية — تكله tklh.sa</title>
        <meta
          name="description"
          content="تكله (tklh.sa) لإدارة وتنسيق المؤتمرات وورش العمل والفعاليات المؤسسية في المملكة العربية السعودية: تخطيط، تسجيل، ضيافة، صوتيات، وبث مباشر."
        />
        <meta name="keywords" content="إدارة وتنسيق مؤتمرات, تنظيم مؤتمرات, إدارة مؤتمرات الرياض, مؤتمرات السعودية, ورش عمل, فعاليات مؤسسية, تكله, tklh" />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={url} />
        <meta property="og:title" content="إدارة وتنسيق مؤتمرات بالسعودية — تكله" />
        <meta property="og:description" content="إدارة وتنظيم المؤتمرات وورش العمل والفعاليات المؤسسية في المملكة." />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Service",
          "serviceType": "إدارة وتنسيق مؤتمرات",
          "name": "إدارة وتنسيق المؤتمرات",
          "url": url,
          "areaServed": { "@type": "Country", "name": "Saudi Arabia" },
          "provider": { "@type": "Organization", "name": "تكله | TKLH", "url": "https://tklh.sa/" },
          "description": "إدارة وتنظيم وتنسيق المؤتمرات وورش العمل والفعاليات المؤسسية في المملكة العربية السعودية."
        })}</script>
      </Helmet>

      <OccasionBody page="conferences" />
    </PageShell>
  );
}
