import { describe, expect, it } from "vitest";
import { textsForLanguage, translateDesignText } from "@/lib/invitations/templateLanguages";

const fields = [
  { key: "1.0", orig: "You are invited" },
  { key: "2.0", orig: "¿Vendrás?" },
  { key: "3.0", orig: "Aurelia" },
];

describe("invitation languages", () => {
  it("Arabic version translates the design wording", () => {
    expect(textsForLanguage(fields, "ar")["1.0"]).toBe("أنتم مدعوون");
  });
  it("English version keeps English wording and translates the Spanish design", () => {
    const t = textsForLanguage(fields, "en");
    expect(t["1.0"]).toBeUndefined();
    expect(t["2.0"]).toBe("Will you come?");
  });
  it("names are never translated", () => {
    expect(translateDesignText("Aurelia", "ar")).toBeUndefined();
  });
  it("the customer's own wording wins for its language only", () => {
    expect(textsForLanguage(fields, "ar", { "1.0": "حياكم" })["1.0"]).toBe("حياكم");
    expect(textsForLanguage(fields, "en", {})["1.0"]).toBeUndefined();
  });
});
