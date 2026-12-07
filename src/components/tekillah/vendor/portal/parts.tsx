import type { HTMLAttributes, ReactNode, TableHTMLAttributes } from "react";
import { L } from "@/i18n/bilingual";
import type { ChipTone } from "./tones";

/** Shared partner-portal pieces (styles in `src/styles/partner.css`). Presentation only. */

export const PortalCard = ({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div className={`tkpp-card ${className}`} {...rest} />
);

export const StatusChip = ({ tone = "plain", children }: { tone?: ChipTone; children: ReactNode }) => (
  <span className="tkpp-chip" data-tone={tone}>
    {children}
  </span>
);

/** One line saying what goes here, and at most one button to the next useful step. */
export const PortalEmpty = ({ title, action }: { title: string; action?: ReactNode }) => (
  <div className="tkpp-empty">
    <i className="tkpp-mark" aria-hidden />
    <p>{title}</p>
    {action}
  </div>
);

const block = (h: number, key?: number) => <span key={key} className="tkpp-sk" style={{ height: h }} />;

/** Skeleton in the shape of the content it stands in for. */
export const PortalSkeleton = ({ kind = "list" }: { kind?: "overview" | "list" | "table" }) => (
  <div className="tkpp-skel" role="status" aria-label={L("جارٍ التحميل…", "Loading…")}>
    {kind === "overview" && (
      <>
        <div className="row r2h">
          {block(250)}
          <div className="row r4" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>{[0, 1, 2, 3].map((i) => block(116, i))}</div>
        </div>
        <div className="row r2h">{[0, 1].map((i) => block(300, i))}</div>
      </>
    )}
    {kind === "list" && (
      <>
        {block(54)}
        {[0, 1, 2].map((i) => block(168, i))}
      </>
    )}
    {kind === "table" && (
      <>
        {block(48)}
        {[0, 1, 2, 3, 4].map((i) => block(52, i))}
      </>
    )}
  </div>
);

/** Sticky header, row hover, stacked cards on phones (cells carry `data-label`). */
export const PortalTable = ({ className = "", ...rest }: TableHTMLAttributes<HTMLTableElement>) => (
  <div className="tkpp-tablewrap">
    <table className={`tkpp-table ${className}`} {...rest} />
  </div>
);
