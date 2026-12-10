import { L } from "@/i18n/bilingual";

/**
 * R7: what a page shows while its code or data arrives: blocks in the shape of the content,
 * never an empty page or a spinner on its own. `inline` sits inside a page that already has its header.
 */
export function PageSkeleton({ kind = "page", inline }: { kind?: "page" | "cards" | "form" | "doc" | "planner"; inline?: boolean }) {
  return (
    <div className={`tk-skel ${kind}${inline ? " inline" : ""}`} role="status" aria-busy="true" aria-label={L("جاري التحميل", "Loading")}>
      {!inline && <i className="bar" />}
      <div className="tk-skel-in">
        <i className="t" /><i className="l" />
        {kind === "form" && <><i className="field" /><i className="field" /><i className="field" /></>}
        {kind === "doc" && <><i className="card" /><i className="tall" /></>}
        {kind === "cards" && <><div className="row"><i className="card" /><i className="card" /><i className="card" /></div><i className="tall" /></>}
        {kind === "planner" && <div className="cols"><i className="tall" /><i className="tall" /></div>}
        {kind === "page" && <><i className="tall" /><div className="row"><i className="card" /><i className="card" /><i className="card" /></div></>}
      </div>
    </div>
  );
}
