import * as Dialog from "@radix-ui/react-dialog";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DesignV2 } from "@/lib/decor";
import { StudioEditor } from "./studio/StudioEditor";

export function DecorStudio({ initial, onClose, onSave, onRequestQuote, onOpenFull }: { initial: DesignV2; onClose: () => void; onSave: (d: DesignV2) => void; onRequestQuote?: (d: DesignV2) => void; onOpenFull?: (d: DesignV2) => void }) {
  return (
    <Overlay open onClose={onClose} overlayClassName="decor-overlay" className="pkg-scope decor-studio" dir="rtl">
          <OverlayBar className="decor-dialog-head">
            <Dialog.Title>شكّلي تنسيقك</Dialog.Title>
            <Dialog.Description>أنتِ تختارين الألوان والترتيب، وحنا ننفذه بنفس جودة الصورة الحقيقية.</Dialog.Description>
            <Button className="decor-close" variant="ghost" size="icon" aria-label="إغلاق الاستوديو" onClick={onClose}><X /></Button>
          </OverlayBar>
          <StudioEditor variant="dialog" initial={initial} onCancel={onClose} onSave={onSave} onRequestQuote={onRequestQuote} onOpenFull={onOpenFull} />
    </Overlay>
  );
}
