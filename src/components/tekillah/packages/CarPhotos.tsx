import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { L } from "@/i18n/bilingual";
import { CAR_PHOTO_SIZE, CAR_THUMB_SIZE } from "@/design/carPhotos";

/** The selected car's photo (4:3) with a strip of its photos: click a thumbnail or swipe the photo to change. */
export function CarPhotos({ name, photos, thumbs }: { name: string; photos: string[]; thumbs: string[] }) {
  const [index, setIndex] = useState(0); const startX = useRef<number | null>(null);
  const label = (n: number) => L(`${name} · صورة ${n + 1} من ${photos.length}`, `${name} · photo ${n + 1} of ${photos.length}`);
  const swipe = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startX.current === null) return; const dx = e.changedTouches[0].clientX - startX.current; startX.current = null;
    if (Math.abs(dx) < 40) return; const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    setIndex(i => (i + ((dx < 0) !== rtl ? 1 : -1) + photos.length) % photos.length);
  };
  return <div className="pkg-car-photos">
    <div className="pkg-car-main" tabIndex={0} role="group" aria-label={L("صور السيارة، بدّل بالأسهم", "Car photos, change with the arrow keys")} onKeyDown={e => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); const rtl = getComputedStyle(e.currentTarget).direction === "rtl"; setIndex(i => (i + ((e.key === "ArrowLeft") === rtl ? 1 : -1) + photos.length) % photos.length); }} onTouchStart={e => { startX.current = e.touches[0].clientX; }} onTouchEnd={swipe}><img src={photos[index]} alt={label(index)} decoding="async" {...CAR_PHOTO_SIZE} /></div>
    <div className="pkg-car-strip" role="group" aria-label={L("صور السيارة", "Car photos")}>{thumbs.map((src, n) => <Button key={src} type="button" variant="ghost" aria-label={label(n)} aria-pressed={n === index} className={n === index ? "selected" : ""} onClick={() => setIndex(n)}><img src={src} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} /></Button>)}</div>
  </div>;
}
