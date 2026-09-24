import { Link } from "react-router-dom";
import { MapPin, Copy, ExternalLink, Star } from "lucide-react";
import { toast } from "sonner";

/**
 * Google Maps reviews: the partner's own Maps link (saved in «بياناتي»)
 * becomes a shareable "rate us on Google" link for customers after an event.
 */
export const GoogleMapsReviewsCard = ({ mapsUrl }: { mapsUrl: string | null }) => {
  if (!mapsUrl) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-foreground/80">
          <MapPin className="h-4 w-4 text-primary" /> اربط موقعك على قوقل ماب لتجمع تقييمات قوقل من عملائك
        </div>
        <Link to="/partner/profile" className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
          إضافة رابط قوقل ماب
        </Link>
      </div>
    );
  }
  const copy = async () => {
    const text = `شكراً لاختياركم لنا 🌿 يسعدنا تقييمكم على قوقل ماب: ${mapsUrl}`;
    await navigator.clipboard.writeText(text);
    toast.success("تم نسخ رسالة طلب التقييم — أرسلها لعميلك بعد المناسبة");
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 font-black text-primary">
        <Star className="h-4 w-4 fill-current text-gold" /> تقييمات قوقل ماب
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        بعد كل مناسبة، أرسل لعميلك رابط التقييم — كل تقييم يرفع ظهورك في بحث قوقل ماب بمدينتك.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
          <Copy className="h-3.5 w-3.5" /> نسخ رسالة طلب التقييم
        </button>
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full border border-primary/40 px-3 py-1.5 text-xs font-bold text-primary">
          <ExternalLink className="h-3.5 w-3.5" /> فتح صفحتي على قوقل ماب
        </a>
      </div>
    </div>
  );
};
