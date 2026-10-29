import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DesignV2 } from "@/lib/decor";
import { StudioEditor } from "./studio/StudioEditor";

export function DecorStudio({ initial, onClose, onSave, onRequestQuote, onOpenFull }: { initial: DesignV2; onClose: () => void; onSave: (d: DesignV2) => void; onRequestQuote?: (d: DesignV2) => void; onOpenFull?: (d: DesignV2) => void }) {
  return (
    <Dialog.Root open onOpenChange={o => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="decor-overlay" />
        <Dialog.Content className="pkg-scope decor-studio" dir="rtl">
          <header className="decor-dialog-head">
            <Dialog.Title>شكّلي تنسيقك</Dialog.Title>
            <Dialog.Description>أنتِ تختارين الألوان والترتيب، وحنا ننفذه بنفس جودة الصورة الحقيقية.</Dialog.Description>
            <Button className="decor-close" variant="ghost" size="icon" aria-label="إغلاق الاستوديو" onClick={onClose}><X /></Button>
          </header>
          <StudioEditor variant="dialog" initial={initial} onCancel={onClose} onSave={onSave} onRequestQuote={onRequestQuote} onOpenFull={onOpenFull} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
