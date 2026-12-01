import { describe, expect, it } from "vitest";
import { catalogServices, needsInterestForm } from "@/components/tekillah/wizard/catalogServices";

describe("wizard final step", () => {
  it("keeps the package step when every chosen service is in the catalog", () => {
    expect(needsInterestForm(["hall", "decor", "photography"])).toBe(false);
    expect(catalogServices(["hall", "hospitality", "audio"])).toEqual(["hall", "hosp", "sound"]);
  });
  it("sends conference, birthday and newborn choices to the interest form", () => {
    expect(needsInterestForm(["booths", "stage", "screens"])).toBe(true);
    expect(needsInterestForm(["photography", "balloons"])).toBe(true);
    expect(needsInterestForm([])).toBe(true);
  });
});
