/** Moyasar single-transaction ceiling agreed by the owner (SAR). */
export const MAX_TRANSACTION_SAR = 150_000;

/** Moyasar amounts are integer halalas (1 SAR = 100 halalas). */
export const toHalalas = (sar: number): number => Math.round(sar * 100);

export type ChargeCheck = { ok: true; halalas: number } | { ok: false; reason: "invalid" | "over_limit" };

export function checkChargeAmount(sar: number): ChargeCheck {
  if (!Number.isFinite(sar) || sar <= 0) return { ok: false, reason: "invalid" };
  if (sar > MAX_TRANSACTION_SAR) return { ok: false, reason: "over_limit" };
  return { ok: true, halalas: toHalalas(sar) };
}
