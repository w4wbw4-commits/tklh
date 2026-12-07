import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FOOT } from "@/design/home";
import { PLATFORM_WHATSAPP_NUMBER } from "@/lib/whatsapp";
import { scrollToSection } from "@/lib/scrollToSection";
import { useTx } from "@/components/tekillah/store/parts";

/** The wine footer of the approved model: wave top, logo, short description, contact lines and three link columns. */
export function HomeFooter() {
  const { p, dir } = useTx(); const { t } = useTranslation();
  return <div className="tkr tkr-ft" dir={dir}><footer className="ft">
    <svg className="wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true"><path className="w1" d="M0 34C200 6 420 2 640 22C860 42 1080 62 1260 44C1340 36 1400 26 1440 22" /><path className="w2" d="M0 48C180 74 380 80 560 64C740 48 880 16 1060 18C1220 20 1340 38 1440 52V80H0Z" /></svg>
    <div className="wrap">
      <div className="grid" data-tk-rv="st">
        <div><span className="logo" role="img" aria-label="TKLH" />
          <p>{p(FOOT.about)}</p>
          <ul className="ft-ct" style={{ marginTop: 14 }}>
            <li><a href={`mailto:${FOOT.email}`}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></svg><span className="ltr">{FOOT.email}</span></a></li>
            <li><a href={`tel:${FOOT.tel}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z" /></svg><span className="ltr">{FOOT.phone}</span></a></li>
          </ul></div>
        <div><h4>{p(FOOT.platform)}</h4><ul>
          <li><a href="#message" onClick={e => { e.preventDefault(); scrollToSection("message"); }}>{p(FOOT.meet)}</a></li>
          <li><Link to="/planner">{p(FOOT.wizard)}</Link></li>
          <li><Link to="/dashboard">{p(FOOT.track)}</Link></li>
        </ul></div>
        <div><h4>{p(FOOT.company)}</h4><ul>
          <li><Link to="/about">{p(FOOT.aboutLink)}</Link></li>
          <li><Link to="/vendor">{p(FOOT.join)}</Link></li>
          <li><a href={`https://wa.me/${PLATFORM_WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer">{p(FOOT.contact)}</a></li>
        </ul></div>
        <div><h4>{p(FOOT.legal)}</h4><ul>
          <li><Link to="/terms-of-service">{p(FOOT.terms)}</Link></li>
          <li><Link to="/privacy-policy">{p(FOOT.privacy)}</Link></li>
          <li><Link to="/refund-policy">{p(FOOT.refund)}</Link></li>
        </ul></div>
      </div>
      <div className="base"><span>{p(FOOT.rights)}</span><span className="ft-cr">{t("footer.cr")}</span><span>{p(FOOT.made)}</span></div>
    </div>
  </footer></div>;
}
