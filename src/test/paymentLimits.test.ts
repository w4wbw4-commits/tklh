import { describe, it, expect } from "vitest";
import { checkChargeAmount, MAX_TRANSACTION_SAR } from "@/lib/payments/limits";

describe("Moyasar transaction ceiling", () => {
  it("allows exactly 150,000 SAR", () => {
    expect(checkChargeAmount(150_000)).toEqual({ ok: true, halalas: 15_000_000 });
  });
  it("rejects anything above 150,000 SAR", () => {
    expect(checkChargeAmount(150_000.01)).toEqual({ ok: false, reason: "over_limit" });
  });
  it("rejects zero or negative amounts", () => {
    expect(checkChargeAmount(0)).toEqual({ ok: false, reason: "invalid" });
  });
  it("ceiling is 150,000", () => expect(MAX_TRANSACTION_SAR).toBe(150_000));
});
