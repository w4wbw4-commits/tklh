import { describe, expect, it } from "vitest";
import { BAND_CEILING, PLANNER, PT, yours } from "./planner";
import { BUDGET_BANDS } from "@/components/tekillah/wizard/journeyData";
import { digits } from "@/components/tekillah/planner/parts";

describe("planner display rules", () => {
  it("every budget pill is one of the site's own bands, and its ceiling is the band's upper end", () => {
    const keys = BUDGET_BANDS.filter(b => b.key !== "undecided").map(b => b.key);
    expect(Object.keys(BAND_CEILING).sort()).toEqual([...keys].sort());
    expect(BAND_CEILING["75_100"]).toBe(100000);
    expect(BAND_CEILING.over_150).toBeNull();
  });
  it("turns Arabic digits typed by the customer into English digits", () => {
    expect(digits("٣٥٠")).toBe("350");
    expect(digits("85,000 ريال")).toBe("85000");
  });
  it("uses Omar's approved 0–1,000 slider, step 10", () => {
    expect(PLANNER.guestSlider).toEqual({ max: 1000, step: 10 });
  });
  it("keeps the self-build path working as Omar requested", () => {
    expect(PLANNER.selfPathOpen).toBe(true);
  });
});
