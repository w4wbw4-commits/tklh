/** Accepted payment marks (mada, Apple Pay, Visa, Mastercard) drawn as small inline badges. */
const Badge = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <span role="img" aria-label={label} dir="ltr"
    className="inline-flex h-7 min-w-[52px] items-center justify-center rounded-md bg-white px-2 shadow-sm ring-1 ring-black/5">
    {children}
  </span>
);

export const PaymentMarks = ({ className = "" }: { className?: string }) => (
  <div className={`flex flex-wrap items-center gap-2 ${className}`}>
    <Badge label="mada">
      <span className="text-[12px] font-black lowercase tracking-tight">
        <span style={{ color: "#259bd6" }}>ma</span><span style={{ color: "#84b740" }}>da</span>
      </span>
    </Badge>
    <Badge label="Apple Pay">
      <span className="flex items-center gap-0.5 text-[12px] font-semibold text-black">
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
          <path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.86-.76-1.47.02-2.83.86-3.59 2.17-1.53 2.66-.39 6.6 1.1 8.75.73 1.05 1.6 2.24 2.73 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.4 1.2-2.46-.03-.01-2.28-.88-2.3-3.5ZM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.68-.92 2.67.97.08 1.96-.49 2.56-1.22Z"/>
        </svg>Pay
      </span>
    </Badge>
    <Badge label="Visa">
      <span className="text-[13px] font-black italic tracking-tight" style={{ color: "#1a1f71" }}>VISA</span>
    </Badge>
    <Badge label="Mastercard">
      <svg viewBox="0 0 38 24" className="h-4 w-7" aria-hidden="true">
        <circle cx="14" cy="12" r="8" fill="#eb001b" />
        <circle cx="24" cy="12" r="8" fill="#f79e1b" />
        <path d="M19 5.7a8 8 0 0 1 0 12.6 8 8 0 0 1 0-12.6Z" fill="#ff5f00" />
      </svg>
    </Badge>
  </div>
);
