import { describe, expect, it } from "vitest";
import { isStrongPassword } from "@/lib/security/password";
import { safeRedirectPath } from "@/lib/security/redirect";

describe("password rule: at least 10 characters, mixed", () => {
  it("accepts 10+ characters with lower, upper and digit", () => {
    expect(isStrongPassword("Tklh2026Riyadh")).toBe(true);
  });
  it("rejects fewer than 10 characters", () => {
    expect(isStrongPassword("Tklh2026a")).toBe(false);
  });
  it("rejects passwords that are not mixed", () => {
    expect(isStrongPassword("alllowercase123")).toBe(false);
    expect(isStrongPassword("ALLUPPERCASE123")).toBe(false);
    expect(isStrongPassword("NoDigitsInThisOne")).toBe(false);
  });
});

describe("sign-in redirect stays on this site", () => {
  it("keeps same-site paths", () => {
    expect(safeRedirectPath("/checkout/abc?x=1", "/")).toBe("/checkout/abc?x=1");
  });
  it("falls back for other hosts and schemes", () => {
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/a?next=https://evil.example"]) {
      expect(safeRedirectPath(bad, "/partner")).toBe("/partner");
    }
    expect(safeRedirectPath(null, "/partner")).toBe("/partner");
  });
});

import { userMessage } from "@/lib/security/errors";

describe("error text shown to people", () => {
  it("hides database internals", () => {
    const shown = userMessage({ code: "42501", message: 'new row violates row-level security policy for table "bookings"' });
    expect(shown).not.toContain("bookings");
  });
  it("keeps messages raised by our own rules", () => {
    expect(userMessage({ code: "P0001", message: "هذا اليوم محجوز" })).toBe("هذا اليوم محجوز");
  });
});
