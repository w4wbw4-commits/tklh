import { useState, useEffect, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { assetUrl } from "@/data/tklhCatalog";
import type { GalleryImage } from "@/lib/tklhPackages";

export const TempPhotoDot = () => <span className="pkg-temp-dot" aria-hidden="true" />;
export function PackageGallery({ images, start, onClose }: { images: GalleryImage[]; start: number | null; onClose: () => void }) {
  const [active, setActive] = useState(0);
  const [group, setGroup] = useState<"hall" | "decor">("hall");
  const touch = useRef<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => { if (start !== null) { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setActive(start); setGroup(images[start]?.group ?? "hall"); } }, [start]);
  const pool = images.map((image, i) => ({ ...image, index: i })).filter(image => image.group === group);
  const position = Math.max(0, pool.findIndex(image => image.index === active));
  const image = pool[position];
  const move = (amount: number) => { const next = pool[(position + amount + pool.length) % pool.length]; if (next) setActive(next.index); };
  return <Dialog.Root open={start !== null} onOpenChange={open => { if (!open) onClose(); }}><Dialog.Portal><Dialog.Overlay className="pkg-lightbox-overlay" /><Dialog.Content className="pkg-lightbox pkg-scope" dir="rtl" onCloseAutoFocus={e => { e.preventDefault(); opener.current?.focus(); }} onKeyDown={e => { if (e.key === "ArrowLeft") { e.preventDefault(); move(1); } if (e.key === "ArrowRight") { e.preventDefault(); move(-1); } }}>
    <Dialog.Title className="sr-only">معرض صور الباقة</Dialog.Title><Dialog.Description className="sr-only">صور القاعة والتنسيق</Dialog.Description>
    <div className="pkg-lightbox-head"><div className="pkg-tabs">{(["hall", "decor"] as const).map(g => <Button key={g} variant="ghost" className={group === g ? "pkg-light-tab active" : "pkg-light-tab"} onClick={() => { setGroup(g); const first = images.findIndex(i => i.group === g); setActive(Math.max(0, first)); }} disabled={!images.some(i => i.group === g)}>{g === "hall" ? "القاعة" : "التنسيق"} ({images.filter(i => i.group === g).length})</Button>)}</div><span dir="ltr">{position + 1} / {pool.length}</span><Button size="icon" variant="ghost" className="pkg-light-tab" aria-label="إغلاق المعرض" onClick={onClose}><X /></Button></div>
    {image && <><div className="pkg-lightbox-stage" onTouchStart={e => { touch.current = e.touches[0]?.clientX ?? null; }} onTouchEnd={e => { const end = e.changedTouches[0]?.clientX; if (touch.current !== null && end !== undefined && Math.abs(end - touch.current) > 40) move(end > touch.current ? 1 : -1); touch.current = null; }}><Button className="pkg-light-arrow prev" size="icon" variant="ghost" aria-label="الصورة السابقة" onClick={() => move(-1)}><ChevronRight /></Button><div className="pkg-full-photo"><img src={assetUrl(image.path)} alt={image.title} />{image.temp && <TempPhotoDot />}</div><Button className="pkg-light-arrow next" size="icon" variant="ghost" aria-label="الصورة التالية" onClick={() => move(1)}><ChevronLeft /></Button></div><div className="pkg-lightbox-caption"><h3>{image.title}</h3><p>{image.description}</p></div></>}
    <div className="pkg-thumbnails">{pool.map(img => <Button key={`${img.path}-${img.index}`} variant="ghost" className={`pkg-thumbnail ${img.index === active ? "active" : ""}`} aria-label={`عرض ${img.title} ${img.index + 1}`} onClick={() => setActive(img.index)}><img src={assetUrl(img.path)} alt="" />{img.temp && <TempPhotoDot />}</Button>)}</div>
  </Dialog.Content></Dialog.Portal></Dialog.Root>;
}