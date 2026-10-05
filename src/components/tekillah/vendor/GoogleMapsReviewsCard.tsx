import { L } from "@/i18n/bilingual";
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
          <MapPin className="h-4 w-4 text-primary" /> {L("اربط موقعك على قوقل ماب لتجمع تقييمات قوقل من عملائك", "Link your Google Maps location to collect Google reviews from your customers")}
        </div>
        <Link to="/partner/profile" className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
          {L("إضافة رابط قوقل ماب", "Add Google Maps link")}
        </Link>
      </div>
    );
  }
  const copy = async () => {
    const text = L(`شكراً لاختياركم لنا 🌿 يسعدنا تقييمكم على قوقل ماب: ${mapsUrl}`, `Thank you for choosing us 🌿 We'd appreciate your review on Google Maps: ${mapsUrl}`);
    await navigator.clipboard.writeText(text);
    toast.success(L("تم نسخ رسالة طلب التقييم — أرسلها لعميلك بعد المناسبة", "Review request message copied — send it to your customer after the event"));
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 font-black text-primary">
        <Star className="h-4 w-4 fill-current text-gold" /> {L("تقييمات قوقل ماب", "Google Maps reviews")}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {L("بعد كل مناسبة، أرسل لعميلك رابط التقييم — كل تقييم يرفع ظهورك في بحث قوقل ماب بمدينتك.", "After every event, send your customer the review link — each review boosts your visibility in Google Maps search in your city.")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
          <Copy className="h-3.5 w-3.5" /> {L("نسخ رسالة طلب التقييم", "Copy review request message")}
        </button>
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full border border-primary/40 px-3 py-1.5 text-xs font-bold text-primary">
          <ExternalLink className="h-3.5 w-3.5" /> {L("فتح صفحتي على قوقل ماب", "Open my Google Maps page")}
        </a>
      </div>
    </div>
  );
};
