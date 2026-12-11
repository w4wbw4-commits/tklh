import * as Dialog from "@radix-ui/react-dialog";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DesignV2 } from "@/lib/decor";
import { StudioEditor } from "./studio/StudioEditor";
import { L } from "@/i18n/bilingual";

export function DecorStudio({ initial, onClose, onSave, onRequestQuote, onOpenFull }: { initial: DesignV2; onClose: () => void; onSave: (d: DesignV2) => void; onRequestQuote?: (d: DesignV2) => void; onOpenFull?: (d: DesignV2) => void }) {
  return (
    <Overlay open onClose={onClose} overlayClassName="decor-overlay" className="pkg-scope decor-studio" dir={L("rtl", "ltr") as "rtl" | "ltr"}>
          <OverlayBar className="decor-dialog-head">
            <Dialog.Title>{L("شكّلي تنسيقك", "Shape your decor")}</Dialog.Title>
            <Dialog.Description>{L("أنتِ تختارين الألوان والترتيب، وحنا ننفذه بنفس جودة الصورة الحقيقية.", "You choose the colours and the arrangement, and we build it to the quality of the real photo.")}</Dialog.Description>
            <Button className="decor-close" variant="ghost" size="icon" aria-label={L("إغلاق الاستوديو", "Close the studio")} onClick={onClose}><X /></Button>
          </OverlayBar>
          <StudioEditor variant="dialog" initial={initial} onCancel={onClose} onSave={onSave} onRequestQuote={onRequestQuote} onOpenFull={onOpenFull} />
    </Overlay>
  );
}
