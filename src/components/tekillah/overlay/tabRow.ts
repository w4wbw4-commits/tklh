import type { KeyboardEvent } from "react";

/**
 * Props for a row that switches views: tablist semantics, one tab stop, and
 * arrow / Home / End keys that move and select (mirrored in right-to-left).
 */
export function tabRow<T extends string>(opts: { ids: readonly T[]; value: T; onChange: (id: T) => void; prefix: string; label: string; panelId?: string; disabled?: (id: T) => boolean }) {
  const { ids, value, onChange, prefix, label, panelId, disabled } = opts;
  const usable = ids.filter(id => !disabled?.(id));
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const at = usable.indexOf(value);
    let next = -1;
    if (e.key === "ArrowLeft") next = at + (rtl ? 1 : -1);
    else if (e.key === "ArrowRight") next = at + (rtl ? -1 : 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = usable.length - 1;
    else return;
    e.preventDefault(); e.stopPropagation();
    const id = usable[(next + usable.length) % usable.length];
    if (id === undefined) return;
    onChange(id);
    document.getElementById(`${prefix}-${id}`)?.focus();
  };
  return {
    list: { role: "tablist" as const, "aria-label": label, onKeyDown },
    tab: (id: T) => ({ role: "tab" as const, id: `${prefix}-${id}`, "aria-selected": value === id, "aria-controls": panelId, tabIndex: value === id ? 0 : -1 }),
    panel: { role: "tabpanel" as const, id: panelId, "aria-labelledby": `${prefix}-${value}` },
  };
}
