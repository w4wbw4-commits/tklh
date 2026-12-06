import { describe, expect, it } from "vitest";
import { Q, STEPS, SURVEY_SETTINGS, OTHER } from "@/design/survey";
import { FOUNDER_PERKS, visiblePerks } from "@/design/founders";
import { buildPayload, cityName, daysToLaunch, isShown, missingRequired, questionTitle, readUtm, stepQuestions, surveyPath, toEnDigits, visibleSteps, type Answers } from "@/lib/survey/logic";

const flat = (a: Answers) => visibleSteps(a).flatMap(s => stepQuestions(s, a));

describe("survey questions", () => {
  it("has Omar's numbers only: 5, 13, 21, 36 and 40 do not exist", () => {
    const nums = Object.keys(Q).map(Number).sort((x, y) => x - y);
    expect(nums).toEqual([1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 37, 38, 39, 41, 42, 43]);
  });
  it("uses every question exactly once across the steps", () => {
    const used = new Set(STEPS.flatMap(s => [...s.q, ...(s.qU ?? [])]));
    expect([...used].sort((x, y) => x - y)).toEqual(Object.keys(Q).map(Number).sort((x, y) => x - y));
  });
  it("has both languages for every title and option", () => {
    for (const q of Object.values(Q)) {
      expect(q.t[0] && q.t[1]).toBeTruthy();
      for (const o of q.o ?? []) { expect(o[0] && o[1]).toBeTruthy(); expect(o[1]).not.toMatch(/[\u0600-\u06FF]/); }
    }
  });
});

describe("survey branching", () => {
  it("runs 7 steps on the married path: sections 6 to 20 and 41, then 37, 38, 39", () => {
    const a: Answers = { "4": "نعم" };
    expect(surveyPath(a)).toBe("m");
    expect(visibleSteps(a)).toHaveLength(7);
    expect(flat(a)).toEqual([1, 2, 3, 4, 6, 7, 8, 41, 9, 10, 11, 12, 14, 15, 16, 18, 19, 17, 20, 37, 38, 39]);
  });
  it("runs 7 steps on the not-married path: 22 to 35, 42 and 43, and 34 in the last step", () => {
    const a: Answers = { "4": "لا" };
    expect(surveyPath(a)).toBe("u");
    expect(visibleSteps(a)).toHaveLength(7);
    expect(flat(a)).toEqual([1, 2, 3, 4, 22, 23, 24, 25, 26, 27, 42, 28, 29, 30, 31, 32, 33, 35, 43, 37, 34, 38, 39]);
  });
  it("shows 7 steps before question 4 is answered and keeps answers when it changes", () => {
    expect(visibleSteps({})).toHaveLength(7);
    const a: Answers = { "4": "نعم", "6": "قاعة" };
    const b: Answers = { ...a, "4": "لا" };
    expect(b["6"]).toBe("قاعة");
    expect(buildPayload({ ...b, "2": "ذكر" })!.answers.q6).toBeUndefined();
  });
  it("blocks the step on required questions only", () => {
    const first = visibleSteps({})[0];
    expect(missingRequired(first, {})).toEqual([2, 3, 4]);
    expect(missingRequired(first, { "2": "ذكر", "3": "1996", "4": "لا" })).toEqual([]);
  });
  it("needs the text when «غير ذلك» is chosen", () => {
    const step = visibleSteps({ "4": "نعم" })[1];
    expect(missingRequired(step, { "4": "نعم", "6": OTHER, "7": "الرياض" })).toEqual([6]);
    expect(missingRequired(step, { "4": "نعم", "6": OTHER, "6o": "خيمة", "7": "الرياض" })).toEqual([]);
  });
  it("shows question 38 only after 37, with the title for that answer", () => {
    expect(isShown(38, {})).toBe(false);
    expect(isShown(38, { "37": "محايد" })).toBe(true);
    expect(questionTitle(38, { "37": "متحمس جدًا" })[0]).toBe("وش أكثر شي متحمس له؟");
    expect(questionTitle(38, { "37": "متحمس" })[0]).toBe("وش أكثر شي متحمس له؟");
    expect(questionTitle(38, { "37": "محايد" })[0]).toBe("وش اللي يخليك محايد؟");
    expect(questionTitle(38, { "37": "غير متحمس" })[0]).toBe("وش اللي مخليك غير متحمس؟");
    expect(questionTitle(38, { "37": "غير متحمس إطلاقًا" })[0]).toBe("وش اللي مخليك غير متحمس؟");
    const last = visibleSteps({ "4": "نعم" })[6];
    expect(missingRequired(last, { "4": "نعم" })).toEqual([37, 39]);
    expect(missingRequired(last, { "4": "نعم", "37": "محايد" })).toEqual([38, 39]);
  });
  it("puts the chosen city after the region options", () => {
    expect(cityName(7, { "7": "جدة" })).toEqual(["جدة", "Jeddah"]);
    expect(cityName(7, { "7": OTHER, "7o": "ينبع" })[0]).toBe("ينبع");
    expect(cityName(23, {})[0]).toBe("المدينة");
  });
});

describe("stored answers", () => {
  it("uses q-number keys, keeps the name apart and converts Arabic digits", () => {
    const p = buildPayload({ "1": " عبدالله محمد ", "2": "ذكر", "3": "1996", "4": "لا", "22": OTHER, "22o": "خيمة ٢", "31": ["تصوير", OTHER], "31o": "ألعاب", "25": "قاعة ١٢" })!;
    expect(p.path).toBe("u");
    expect(p.name).toBe("عبدالله محمد");
    expect(p.answers.q1).toBeUndefined();
    expect(p.answers).toMatchObject({ q2: "ذكر", q3: "1996", q4: "لا", q22: "غير ذلك", q22o: "خيمة 2", q31: ["تصوير", "غير ذلك"], q31o: "ألعاب", q25: "قاعة 12" });
  });
  it("is not built before question 4 is answered", () => { expect(buildPayload({ "2": "ذكر" })).toBeNull(); });
  it("converts Arabic and Persian digits", () => { expect(toEnDigits("٠١٢٣٤٥٦٧٨٩ ۱۲۳")).toBe("0123456789 123"); });
  it("keeps utm_* and ref only", () => {
    expect(readUtm("?utm_source=whatsapp&utm_medium=share&ref=a&name=x&phone=0500000000")).toEqual({ utm_source: "whatsapp", utm_medium: "share", ref: "a" });
  });
});

describe("founding members", () => {
  it("shows perks 1 and 4 and hides perks 2 and 3", () => {
    expect(FOUNDER_PERKS.map(p => p.show)).toEqual([true, false, false, true]);
    expect(visiblePerks().map(p => p.id)).toEqual(["opening", "more"]);
  });
  it("writes no percentage or amount in any perk", () => {
    for (const p of FOUNDER_PERKS) expect([...p.title, ...p.body].join(" ")).not.toMatch(/[%٪]|\d/);
  });
  it("launches on 15 December 2026 at midnight Riyadh time, with the counter hidden before 200 memberships", () => {
    expect(SURVEY_SETTINGS.launchAt).toBe("2026-12-15T00:00:00+03:00");
    expect(SURVEY_SETTINGS.publicCounterFrom).toBe(200);
    expect(SURVEY_SETTINGS.seats).toBe(1000);
    expect(daysToLaunch(SURVEY_SETTINGS.launchAt, Date.parse("2026-12-06T21:00:00Z"))).toBe(8);
    expect(daysToLaunch(SURVEY_SETTINGS.launchAt, Date.parse("2026-12-14T22:00:00Z"))).toBe(-1);
  });
  it("keeps social icons hidden while the links are empty", () => { expect(SURVEY_SETTINGS.social.every(s => s.url === "")).toBe(true); });
});
