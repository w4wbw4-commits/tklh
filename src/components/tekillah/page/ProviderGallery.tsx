import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Overlay } from "@/components/tekillah/overlay/Overlay";
import { photoImg } from "@/design/images";
import { PROVIDER_TEXT as T } from "@/design/providerPage";
import { usePageLang } from "./PageParts";

/** Provider photos: main picture, thumbnails and a full-screen lightbox (arrows, arrow keys, swipe, Esc). */
export function ProviderGallery({ photos, name }: { photos: string[]; name: string }) {
  const { ar, tx } = usePageLang(); const [at, setAt] = useState(0); const [open, setOpen] = useState(false); const startX = useRef<number | null>(null);
  const n = photos.length; const i = Math.min(at, Math.max(0, n - 1));
  const move = (by: number) => setAt(c => (Math.min(c, n - 1) + by + n) % n);
  const Prev = ar ? ChevronRight : ChevronLeft; const Next = ar ? ChevronLeft : ChevronRight;
  const keys = (e: React.KeyboardEvent) => { if (n < 2) return; if (e.key === "ArrowLeft") { e.preventDefault(); move(ar ? 1 : -1); } else if (e.key === "ArrowRight") { e.preventDefault(); move(ar ? -1 : 1); } };
  const swipe = { onTouchStart: (e: React.TouchEvent) => { startX.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => { if (startX.current === null || n < 2) return; const dx = e.changedTouches[0].clientX - startX.current; startX.current = null; if (Math.abs(dx) > 40) move((dx < 0) !== ar ? 1 : -1); } };
  const alt = (k: number) => `${name} · ${tx(...T.photo)} ${k + 1}`;
  const arrows = n > 1 && <>
    <button type="button" className="nv p" aria-label={tx(...T.prev)} onClick={() => move(-1)}><Prev aria-hidden="true" /></button>
    <button type="button" className="nv n" aria-label={tx(...T.next)} onClick={() => move(1)}><Next aria-hidden="true" /></button>
    <span className="ct" dir="ltr">{i + 1} / {n}</span>
  </>;
  if (!n) return <div className="tkpr-gal"><div className="tkpr-main none"><i aria-hidden="true" /><span>{tx(...T.soon)}</span></div></div>;
  return (
    <div className="tkpr-gal">
      <div className="tkpr-main" role="group" aria-label={`${tx(...T.photos)} ${name}`} onKeyDown={keys} {...swipe}>
        <button type="button" className="im" aria-haspopup="dialog" aria-label={`${tx(...T.open)} · ${alt(i)}`} onClick={() => setOpen(true)}>
          <img key={photos[i]} {...photoImg(photos[i], "card", true)} alt={alt(i)} />
        </button>
        {arrows}
      </div>
      {n > 1 && <div className="tkpr-th" role="group" aria-label={`${tx(...T.photos)} ${name}`}>
        {photos.map((src, k) => <button key={src} type="button" aria-pressed={k === i} aria-label={`${tx(...T.photo)} ${k + 1}`} onClick={() => setAt(k)}><img {...photoImg(src, "thumb")} alt="" /></button>)}
      </div>}
      <Overlay open={open} onClose={() => setOpen(false)} overlayClassName="tkpr-lb-scrim" className="tkpr-lb" dir={ar ? "rtl" : "ltr"} aria-describedby={undefined} onKeyDown={keys} {...swipe}>
        <Dialog.Title className="sr-only">{`${tx(...T.photos)} ${name}`}</Dialog.Title>
        <button type="button" className="x" aria-label={tx(...T.close)} onClick={() => setOpen(false)}><X aria-hidden="true" /></button>
        <img key={photos[i]} {...photoImg(photos[i], "full", true)} alt={alt(i)} />
        {arrows}
      </Overlay>
    </div>
  );
}
