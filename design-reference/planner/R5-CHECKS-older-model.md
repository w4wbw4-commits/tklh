# R5 planner checks

## Delivered
Display-font titles, numbered step circles with ticks, live summary card and men/women hall drawings, event/date/city/guest controls in the model order, approved guest sliders, existing budget-band pills and exact-budget input, service tiles and selection bar, vision letter and idea chips, optional references, venue cards, service rows opening the existing windows, engine totals and budget comparison, total card and phone bar.

## Owner decisions
- «زواجك» for weddings; «مناسبتك» for other occasions, never «ليلتك».
- Slider: 0–1,000, step 10, marks 0 / 250 / 500 / 750 / +1,000. Counter limit stays 5,000.
- «ثبّت باقتك» opens the existing short name/phone window, not the three order-confirmation steps.
- Self-build stays enabled, with no disabled «قريبًا» badge.

## Checked
All four primary steps at 390 and 1440, light and dark. English at 1440 light and 390 dark, no Arabic in primary planner text; dinner service window and request window checked in English. No horizontal document scroll in the captures. No runtime/console errors apart from preview instrumentation's pre-existing non-forwarded-ref warnings. Matching Cloud calls were intercepted with an empty browser-only response: actual local parsing, ranking and pricing still ran. No request sent; no database write.

Clicks: event tile; missing-field Next state; date picker day and Esc; city; Arabic-digit guest entry; plus/minus; both sliders; exact budget and back to bands; budget pill; service tiles; Next; self-build card and team card; idea chip add/remove; extra-details switch; arrange; venue swap and total read-back; dinner window and Esc; confirmation window and Esc.

180 tests passed, including existing package parity and pricing tests. Preview build OK.

## Still different or unverified
- Header and footer remain the existing site's versions, not the model's preview-only header/footer.
- Eight existing wedding services, not the model's eleven: no unpriced oud, specialty coffee or free-text service added. Existing noncatalog occasion choices still go to the interest form.
- Budget bands use existing project bands, not the model's numbers. They are a planner-local guide; the engine itself is unchanged. Budget guidance is not newly saved with package requests.
- Untouched packages keep their existing total and hide line prices. Altered/engine packages use existing calculated amounts. No model prices copied.
- Service rows open the existing service windows, not new inline option panels; existing decor call/studio entries remain.
- No automatic budget-fit action; no new per-guest quote or alternative venue capacity labels.
- The venue without a real photo uses the official chair placeholder; existing real photos remain untouched.
- The supplied mobile result image is 288 pixels wide and the calendar reference is 1143 pixels wide, although the brief describes 390/1440. The supplied images are preserved as received.
- Only light reference images were supplied. Dark site captures are provided, but there is no corresponding dark model image. No new model image is fabricated.
- Planner helper text contrast was lifted. Existing outside-month calendar dates and footer labels were not changed; AA is not claimed for every shared surface.
- Full nested decor studio/call/gallery, saved studio summaries and noncatalog interest forms have not been completely translated/checked in this phase. Their existing actions stay.
- Live AI availability, sending a real request and its database read-back were not exercised: no database-write approval was given. No production publish performed.

## Project rule 10
(a) Files: PlanningWizard and wizard step files from the initial R5 commit; planner display/card/hall helpers; src/design/planner.ts and test; planner generated/extra CSS; CSS generator; supplied references; DecorChoice, ServiceSheet and PackageRequest language presentation; roadmap and AGENTS.
(b) Database: nothing changed, no migrations/functions/rows written.
(c) Numbers: only the expressly approved new guest slider scale; counter limits, catalog prices, totals, deposit and pricing functions unchanged. No numeric approval pending.
(d) Exceptions/omissions are listed above. Short request window and working self-build are owner-approved deviations from the model.
