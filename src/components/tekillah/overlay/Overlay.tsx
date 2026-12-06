import { forwardRef, useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";

/**
 * One overlay behaviour for every customer dialog, sheet and lightbox.
 * Radix supplies the focus trap, top-most-only Esc and the counted body scroll
 * lock; this wrapper adds what each overlay used to do by hand: it remembers
 * the element that opened it and gives focus back on close, and it marks the
 * page while any overlay is open so smooth scrolling stays off underneath.
 * There are no close timers, so reopening right after closing cannot be undone
 * by a late close.
 */
let openCount = 0;
const mark = (delta: number) => {
  openCount = Math.max(0, openCount + delta);
  if (openCount) document.documentElement.setAttribute("data-overlay-open", "");
  else document.documentElement.removeAttribute("data-overlay-open");
};
export const overlayIsOpen = () => openCount > 0;

type ContentProps = Omit<ComponentPropsWithoutRef<typeof Dialog.Content>, "title">;
export interface OverlayProps extends ContentProps {
  open: boolean;
  /** Called for Esc, an outside press and the close button. */
  onClose: () => void;
  overlayClassName?: string;
  children: ReactNode;
}

export const Overlay = forwardRef<HTMLDivElement, OverlayProps>(function Overlay(
  { open, onClose, overlayClassName, children, onCloseAutoFocus, ...content }, ref,
) {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  // Read during render: by the time effects run, focus has already moved inside.
  if (open && !wasOpen.current && typeof document !== "undefined") {
    opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  }
  wasOpen.current = open;
  useEffect(() => { if (!open) return; mark(1); return () => mark(-1); }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlayClassName} />
        <Dialog.Content
          ref={ref}
          {...content}
          onCloseAutoFocus={event => {
            onCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            const el = opener.current;
            if (el?.isConnected) { event.preventDefault(); el.focus(); }
          }}
        >
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
});

/** Top or bottom bar of an overlay: a plain block, so it is not announced as a page banner or footer. */
export const OverlayBar = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function OverlayBar(props, ref) {
  return <div ref={ref} {...props} />;
});

export const OverlayTitle = Dialog.Title;
export const OverlayDescription = Dialog.Description;
export const OverlayClose = Dialog.Close;
