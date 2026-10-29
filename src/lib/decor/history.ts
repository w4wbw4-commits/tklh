import type { DesignV2 } from "./schema";

export const HISTORY_LIMIT = 50;

export interface History { past: DesignV2[]; present: DesignV2; future: DesignV2[]; lastKey?: string }
export type HistoryAction =
  | { type: "apply"; update: (d: DesignV2) => DesignV2; coalesce?: string }
  | { type: "undo" } | { type: "redo" }
  | { type: "reset"; design: DesignV2 }
  | { type: "load"; design: DesignV2 };

export const initHistory = (present: DesignV2): History => ({ past: [], present, future: [] });

export function historyReducer(h: History, a: HistoryAction): History {
  switch (a.type) {
    case "apply": {
      const next = a.update(structuredClone(h.present));
      if (JSON.stringify(next) === JSON.stringify(h.present)) return h;
      // consecutive edits with the same key (e.g. typing notes) collapse into one step
      if (a.coalesce && a.coalesce === h.lastKey) return { ...h, present: next, future: [] };
      return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [], lastKey: a.coalesce };
    }
    case "undo": {
      if (!h.past.length) return h;
      const prev = h.past[h.past.length - 1];
      return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future].slice(0, HISTORY_LIMIT) };
    }
    case "redo": {
      if (!h.future.length) return h;
      const [next, ...rest] = h.future;
      return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: rest };
    }
    case "reset":
    case "load":
      if (JSON.stringify(a.design) === JSON.stringify(h.present)) return h;
      return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: a.design, future: [] };
  }
}
