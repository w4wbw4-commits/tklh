/** Status chip tones for the partner portal; display only, never used for logic. */
export type ChipTone = "pending" | "confirmed" | "deposit" | "completed" | "cancelled" | "men" | "women" | "both" | "plain";

export const bookingTone = (status: string): ChipTone =>
  status === "pending" ? "pending" : status === "confirmed" ? "confirmed" : status === "completed" ? "completed" : "cancelled";
