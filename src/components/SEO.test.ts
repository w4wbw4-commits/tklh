import { describe, expect, it } from "vitest";
import { pageTitle } from "./SEO";

describe("pageTitle", () => {
  it("ends Arabic titles with « · تِكله» and never keeps a long dash or a bar", () => {
    expect(pageTitle("الباقة 2 — تكله")).toBe("الباقة 2 · تِكله");
    expect(pageTitle("404 — الصفحة غير موجودة | تِكله")).toBe("404 · الصفحة غير موجودة · تِكله");
    expect(pageTitle("شروط الاستخدام | TKLH")).toBe("شروط الاستخدام · تِكله");
  });
  it("ends English titles with the Latin brand", () => {
    expect(pageTitle("Package 2")).toBe("Package 2 · TKLH");
    expect(pageTitle("Create an invitation — luxury e-invitations | TKLH")).toBe("Create an invitation · luxury e-invitations · TKLH");
  });
});
