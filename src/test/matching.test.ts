import { describe,it,expect } from "vitest";
import { parseText,applyEvent,mergeAI,dropSignal } from "@/lib/matching/understanding";
import { computePackage,suggestTier } from "@/lib/matching/ranking";
import { DEFAULT_EVENT,TIERS,grand,venueState } from "@/lib/tklhPackages";
import { CATALOG } from "@/data/tklhCatalog";
describe("intelligent package understanding",()=>{
 it("reads separate guest counts",()=>{const E=parseText("200 رجل و150 حريم");expect(E.men).toBe(200);expect(E.women).toBe(150);const ev=applyEvent(E,DEFAULT_EVENT);expect(ev.men).toBe(200);expect(ev.women).toBe(150);for(const tier of TIERS){const p=computePackage(tier,ev,E);const hall=CATALOG.venues.find(x=>x.id===p.selections.hall);if(hall)expect(venueState(hall,ev).ok).toBe(true);}});
 it("rejects huge stage without rejecting nature",()=>{const E=parseText("ما ابي ستيج ضخم، طبيعي وخضرة");expect(E.avoidStyles).toEqual(expect.arrayContaining(["grand","stage"]));expect(E.styles).toContain("natural");expect(E.lux).toBe(false);});
 it("never picks primary rejected red",()=>{const E=parseText("بدون احمر، وابيض كثير");expect(E.colors).toContain("white");expect(E.avoid).toContain("red");for(const tier of TIERS){const p=computePackage(tier,DEFAULT_EVENT,E);const k=CATALOG.decor.find(x=>x.id===p.selections.kosha);expect(k?.colors[0]).not.toBe("red");}});
 it("parses 45 thousand budget",()=>expect(parseText("الميزانية 45 الف بس").budgetMax).toBe(45000));
 it("negates linked band and DJ and reads weekday",()=>{const E=parseText("نبي الخميس، بدون فرقة ودي جي");expect(E.day).toBe(4);expect(E.services.band).toBe(false);expect(E.services.dj).toBe(false);for(const tier of TIERS){const p=computePackage(tier,DEFAULT_EVENT,E);expect(p.selections.band).toBeNull();expect(p.selections.dj).toBeNull();}});
 it("reads malka and lilac",()=>{const E=parseText("ملكة بسيطة باللون الليلكي");expect(E.event).toBe("خطوبة / ملكة");expect(E.colors).toContain("purple");expect(E.styles).toContain("minimal");});
 it("does not trust unknown ids or override explicit rejection",()=>{const E=parseText("بدون احمر، بدون فرقة");const merged=mergeAI(E,{colors:["red","fake"],picks:{basic:{kosha:"fake",hall:"fake"}},services:{band:true}},DEFAULT_EVENT);expect(merged.colors).not.toContain("red");expect(merged.services.band).toBe(false);expect(merged.ai?.basic?.kosha).toBeUndefined();});
 it("keeps explicit wanted color against a mistaken AI rejection",()=>{const E=parseText("ابيض، بدون احمر");const m=mergeAI(E,{avoid:["white"],colors:[]},DEFAULT_EVENT);expect(m.colors).toContain("white");expect(m.avoid).not.toContain("white");});
 it("reads written small budgets",()=>expect(parseText("ميزانيتي خمسة آلاف").budgetMax).toBe(5000));
 it("removing a signal clears AI ranking and recomputes safely",()=>{const E=parseText("وردي ابيض ميزانية 45 الف");E.ai={basic:{kosha:"K-H1"}};const next=dropSignal(E,{type:"color",v:"pink",label:"وردي"});expect(next.colors).not.toContain("pink");expect(next.ai).toBeNull();});
 it("budget fitting remains honest when impossible",()=>{const E=parseText("ميزانية 5 الاف بس، ابيض اقواس");for(const tier of TIERS){const p=computePackage(tier,DEFAULT_EVENT,E);expect(grand(p)).toBeGreaterThan(5000);expect(p.selections.kosha).toBeTruthy();}expect(suggestTier(E,DEFAULT_EVENT)).toBe("basic");});
});
