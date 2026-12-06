import { useState, useEffect, useRef } from "react";
import { Overlay } from "@/components/tekillah/overlay/Overlay";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { catalogImg } from "@/design/images";
import { L } from "@/i18n/bilingual";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GalleryImage } from "@/lib/tklhPackages";

export const TempPhotoDot = () => <span className="pkg-temp-dot" aria-hidden="true" />;
const GROUPS = ["hall", "decor"] as const; type Group = (typeof GROUPS)[number];
export function PackageGallery({ images, start, onClose }: { images: GalleryImage[]; start: number | null; onClose: () => void }) {
  const [active, setActive] = useState(0);
  const [group, setGroup] = useState<"hall" | "decor">("hall");
  const touch = useRef<number | null>(null);
  useEffect(() => { if (start !== null) { setActive(start); setGroup(images[start]?.group ?? "hall"); } }, [start]);
  const pool = images.map((image, i) => ({ ...image, index: i })).filter(image => image.group === group);
  const position = Math.max(0, pool.findIndex(image => image.index === active));
  const image = pool[position];
  const showGroup = (g: Group) => { setGroup(g); const first = images.findIndex(i => i.group === g); setActive(Math.max(0, first)); };
  const groupTabs = tabRow({ ids: GROUPS, value: group, onChange: showGroup, prefix: "pkg-lightbox-tab", label: L("صور القاعة أو التنسيق", "Venue or decor photos"), panelId: "pkg-lightbox-panel", disabled: g => !images.some(i => i.group === g) });
  const move = (amount: number) => { const next = pool[(position + amount + pool.length) % pool.length]; if (next) setActive(next.index); };
  return <Overlay open={start !== null} onClose={onClose} overlayClassName="pkg-lightbox-overlay" className="pkg-lightbox pkg-scope" dir="rtl" onKeyDown={e => { if (e.key === "ArrowLeft") { e.preventDefault(); move(1); } if (e.key === "ArrowRight") { e.preventDefault(); move(-1); } }}>
    <Dialog.Title className="sr-only">معرض صور الباقة</Dialog.Title><Dialog.Description className="sr-only">صور القاعة والتنسيق</Dialog.Description>
    <div className="pkg-lightbox-head"><div className="pkg-tabs" {...groupTabs.list}>{GROUPS.map(g => <Button key={g} {...groupTabs.tab(g)} variant="ghost" className={group === g ? "pkg-light-tab active" : "pkg-light-tab"} onClick={() => showGroup(g)} disabled={!images.some(i => i.group === g)}>{g === "hall" ? "القاعة" : "التنسيق"} ({images.filter(i => i.group === g).length})</Button>)}</div><span dir="ltr">{position + 1} / {pool.length}</span><Button size="icon" variant="ghost" className="pkg-light-tab" aria-label="إغلاق المعرض" onClick={onClose}><X /></Button></div>
    {image && <><div className="pkg-lightbox-stage" {...groupTabs.panel} onTouchStart={e => { touch.current = e.touches[0]?.clientX ?? null; }} onTouchEnd={e => { const end = e.changedTouches[0]?.clientX; if (touch.current !== null && end !== undefined && Math.abs(end - touch.current) > 40) move(end > touch.current ? 1 : -1); touch.current = null; }}><Button className="pkg-light-arrow prev" size="icon" variant="ghost" aria-label="الصورة السابقة" onClick={() => move(-1)}><ChevronRight /></Button><div className="pkg-full-photo"><img {...catalogImg(image.path, "full", true)} alt={image.title} />{image.temp && <TempPhotoDot />}</div><Button className="pkg-light-arrow next" size="icon" variant="ghost" aria-label="الصورة التالية" onClick={() => move(1)}><ChevronLeft /></Button></div><div className="pkg-lightbox-caption"><h3>{image.title}</h3><p>{image.description}</p></div></>}
    <div className="pkg-thumbnails">{pool.map(img => <Button key={`${img.path}-${img.index}`} variant="ghost" className={`pkg-thumbnail ${img.index === active ? "active" : ""}`} aria-label={`عرض ${img.title} ${img.index + 1}`} onClick={() => setActive(img.index)}><img {...catalogImg(img.path, "thumb")} alt="" />{img.temp && <TempPhotoDot />}</Button>)}</div>
  </Overlay>;
}