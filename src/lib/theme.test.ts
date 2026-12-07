import { beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_KEY, resolveTheme, setTheme } from "./theme";

const device = (dark: boolean) => { window.matchMedia = vi.fn().mockReturnValue({ matches: dark, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia; };

describe("light/dark choice", () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.className = ""; document.documentElement.removeAttribute("data-theme"); });

  it("is saved under tklh-theme", () => { expect(THEME_KEY).toBe("tklh-theme"); });

  it("follows the device setting until the visitor chooses", () => {
    device(true); expect(resolveTheme()).toBe("dark");
    device(false); expect(resolveTheme()).toBe("light");
  });

  it("the saved choice wins over the device setting", () => {
    device(true); localStorage.setItem(THEME_KEY, "light"); expect(resolveTheme()).toBe("light");
    device(false); localStorage.setItem(THEME_KEY, "dark"); expect(resolveTheme()).toBe("dark");
  });

  it("pressing the button sets data-theme and the dark class on <html> and saves the choice", () => {
    device(false);
    setTheme("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    setTheme("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
  });
});
