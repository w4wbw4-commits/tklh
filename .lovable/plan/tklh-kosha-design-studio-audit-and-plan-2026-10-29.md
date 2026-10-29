# TKLH Kosha Design Studio — Audit and Plan

Updated with your "Approved with modifications" decisions. No code has been changed yet. Work starts when you approve this version: front-end work plus separate candidate backend code only. Nothing gets deployed, published or applied to the live database.

## 1. What exists today (audit)

**Where it lives.** The "شكّلي تنسيقك" studio is a pop-up window, not its own page. It opens from the "اختاري وشكّلي" card on two screens: the planner step where the customer picks services (only once decor is picked), and the package page's decor sheet. Saved designs show up in the package summary, the receipt and the WhatsApp message.

**Design state.** There is one small object per design: base kosha, up to 3 flower colors, sofa color, backdrop color, flower spread (4 choices), density (3), sofa position (3), lighting (3) and notes. Changes stay in a draft until saved, and Cancel throws them away. Saving writes the design into the shared package and stores it in the browser. There is no undo/redo, no version number, no presets and no export.

**Visuals.**
- The 25 kosha photos are real but fixed. Nothing in them can be edited, and they must never be recolored or generated (existing rule).
- The live drawing is a flat 600×360 image, rebuilt as one block of text on every change. The backdrop shape follows the kosha's catalog tags (arches, wave, frames, otherwise curtains). Flowers are seeded circles, the sofa is drawn from rectangles, and candles or light strips appear when tagged. No single element can be selected, moved or styled on its own.
- There is no 3D anywhere. Three.js is not installed.

**Catalog and inventory.** The 25 kosha designs (1,220–6,080 SAR, classes A/B/C) live in a fixed list inside the app. That list has no partner link, dimensions, materials, flower types, quantities or availability. Partner packages in the database store only name, price and what's included. **No partner inventory of flowers, sofas, materials or stage sizes exists.**

**Pricing.** The base kosha price is read from that fixed list in the browser. Colors and arrangement are included in the price, and full density is confirmed by a coordinator. The request total is still calculated in the browser (already flagged in the earlier audit).

**Integrations.** A sent package request stores the design inside the request record. Guests can only create requests, and only admins can read them. There is no admin screen for these requests yet. Partners can't see any request or design, and designs aren't linked to bookings.

## 2. Real features vs. prototypes

| Item | Status after this plan |
|---|---|
| Shared design engine, undo/redo, presets, save/load, versioning, export | Real, fully working in the browser |
| Interactive 2D scene with selectable layers | Real |
| 3D scene | Real 3D, built from code-made shapes and **labeled as a prototype** until proper models exist |
| Stage types, flower types, sofa materials, sizes | Visual only. Sent as a request; the coordinator confirms availability and price. No price change shown |
| Partner sees design / inventory check / server price | **Not live.** Built as separate candidate code and tests only (no database change in production) |

## 3. Studio layout and navigation

- **Two ways in:** the current "اختاري وشكّلي" entry points in the planner and package page stay as they are, plus a new full-screen `/studio` page. Both open the same editor on the same saved design, and "رجوع" returns the customer to where they came from.
- **Desktop:** large interactive preview on the left, settings on the right (RTL), and one toolbar for view (2D/3D, front / angled / top) and history (undo, redo, reset). Next to it: presets, save, export and "طلب عرض سعر".
- **Mobile (390px):** preview at the top and a bottom sheet with tabs (المسرح، الكنب، الورد، الخلفية، الإضاءة). Objects are big enough to tap, and the page never scrolls sideways.
- TKLH identity stays: olive green, warm beige and off-white, the current Arabic fonts, RTL. No other pages change.
- The real kosha photo stays visible as "الأساس". Each drawing carries a clear label: "رسم توضيحي" (2D) or "تصوّر ثلاثي الأبعاد أولي" (3D).

**Price display (Decision A).**
- The known base kosha price is shown in its own line.
- Colors and arrangement stay "مشمولة بالسعر", as they are today.
- Every new stage, flower, sofa, backdrop, material or size option shows "التوفر والسعر النهائي يؤكده المنسق" and is listed under "طلبات تخصيص بانتظار التسعير". It is never shown as free and never added to the total.

## 4. Interactive 2D editor

- Separate layers: floor and stage, backdrop and arches, curtains, sofa and furniture, flower groups, decorative objects, lighting.
- Click or tab to select any object; its settings open in the panel.
- Drag and drop moves the sofa, furniture and flower groups between valid anchor points. Arrow keys do the same for keyboard users.
- Resize handles on the stage, sofa, arches and flower groups stay within allowed sizes.
- Impossible positions are blocked. Overlaps show a clear warning on the object and in the panel.
- With today's choices, the default look matches the current drawing.

## 5. Interactive 3D preview

- Loads only when the customer opens 3D. If the device can't show 3D, it falls back to 2D with a message.
- Real 3D shapes built from the same design and the same measurements as 2D, so both always show the same thing.
- Stage types: straight, circular, double arch, classic, modern, royal. Plus arches, panels, curtains with folds and geometric frames.
- Tap or click an object in 3D to select it; the same panel opens.
- Materials: velvet, linen, leather, gold metal, wood. Adjustable lighting: warm white, neutral white, soft ambient and stage accent, with shadows.
- Orbit and zoom with limits, front / angled / top views, and touch pinch and drag.
- Redraws only when something changes. Reduced-motion turns off camera animations, and sharpness drops on weaker phones.
- Labeled "معاينة ثلاثية الأبعاد أولية" until premium models exist.

## 6. Flowers that look different

- Each flower type has its own shape in both 2D and 3D, not just a different color:
  - Rose: spiral cupped petals.
  - Peony: large, layered, ruffled bloom.
  - Hydrangea: dome of many small florets.
  - Baby's breath: airy sprays of tiny dots on thin stems.
- Per group: up to 3 colors, density, scale, an anchor point on the stage, and symmetric or asymmetric spread.
- Large groups reuse one shape per flower type and are drawn in batches, so they stay fast.

## 7. Measurements and checks

- One measurement system in centimeters for the stage, furniture, arches and flowers, shared by 2D and 3D.
- Checks: stage width, depth and height, sofa size and position, arch size, flower group size, collisions and keeping objects on the stage.
- Any design that passes these checks is labeled "تصور مبدئي — التنفيذ الفعلي يؤكده المنسق والمزود". Passing never means it can be built.

## 8. Models and assets (Decision C)

- Start with code-made shapes plus free CC0 models (sofa, chairs, candle holders, planters) from Kenney or poly.pizza, with the license checked on the source page and logged in a credits file.
- Each object type goes through one model slot, so a premium model can replace the code-made one later without touching the design engine.
- Nothing is bought, and no paid service is added.
- Still needed for premium quality (listed in the final report): royal/classic stage set, carved arch, real rose/peony/hydrangea models, velvet and gold textures.
- Free CC0 textures (fabric, wood, marble) from Poly Haven or ambientCG, kept small.

## 9. Design data

```text
DesignV2 {
  version: 2, id, baseKosha, presetId?, units: "cm"
  stage:    { type, width, depth, height, floor }
  backdrop: { kind: curtains|panels|arches|geometric, color, material }
  arches:   [{ style, color, width, height }]
  sofa:     { shape, color, material, anchor, width }
  props:    [{ kind, anchor }]
  flowers:  { groups: [{ type, colors[], density, anchor, scale }], symmetry }
  lighting: { mode: warm|neutral|ambient|accent }
  notes
}
```
- One design object drives both 2D and 3D, so the two views can't drift apart.
- Undo and redo keep the last 50 steps. Reset and load presets.
- Every value is checked and saved in a fixed format.
- Old designs open as version 2 automatically and save back without losing anything. The current summary, receipt and WhatsApp text stay exactly as they are.
- Presets come from the 25 real kosha designs (shape and colors taken from their tags).
- Export gives a design sheet (text and JSON) plus a preview image.

**What saving keeps, inside the existing request flow:** design ID, base kosha, full design, materials and flowers, measurements, a preview image where possible, notes, the known base price, and the list of options waiting for coordinator pricing. No new tables, and no change to payments.

## 10. Partner integration (candidate only, `review/decor-studio/`)

Prepared but never deployed or applied:
- A partner inventory: item, type, material, colors, dimensions, quantity, price rule, availability.
- A link from each design to its request, readable only by the customer, admins and the assigned partner.
- A server function that checks the design against the partner's stock and calculates the official price; the browser total is ignored.
- A partner review screen showing choices, quantities, colors, sizes, notes and the preview.
- Isolated tests for all of the above. Going live needs a separate approval.

## 11. Risks

- 3D adds roughly 150–250 KB (compressed) of extra download. It loads only when the customer opens 3D.
- Dense flowers on low-end phones: the number of flowers is capped and density lowers automatically.
- Shadows and fabric look are the costliest effects, so mobile gets one light with soft shadows.
- The sandbox has no GPU, so 3D looks, smoothness and touch feel have to be checked on real devices.

## 12. Phases

1. **Design engine:** version 2 data, measurements, history, checks, presets, upgrade of old designs, export.
2. **Interactive 2D editor:** layers, selection, drag and drop, keyboard moves, resize handles, overlap warnings, the four flower shapes.
3. **Studio layout:** `/studio` page and the current entry points, desktop split, mobile bottom sheet, toolbar, price display, saving into the existing request flow.
4. **3D preview:** lazy loading, fallback, stage/backdrop/flower/sofa shapes, selection, materials, lighting, camera views.
5. **Free models and polish:** download, license check, credits file, swap-ready model slots.
6. **Partner and server candidates** in `review/decor-studio/` with isolated tests.
7. **Testing:** automated tests, desktop and 390px screenshots, keyboard, reduced motion, 3D load size.

**After every phase:** run the related tests and type checks, confirm the planner and package flows still work, list any new issues, and move on only if the phase passes within the restrictions.

**Final check and report:** every option visibly works; 2D and 3D match; undo/redo works; old designs still open; the phone layout is usable; planner and package flows are fine; sign-in, bookings and payments are untouched. The report covers: what works, changed screens and pages, test results, preview limits, missing premium models, remaining backend work, known issues, and readiness for your manual check.

Not touched in any phase: sign-in/OTP, account identities, admin rights, the live database, payments, live bookings, secrets, deployment settings, publishing.

## Technical details

- React 18 project: `three`, `@react-three/fiber@^8.18`, `@react-three/drei@^9.122`, `@types/three`. The 3D canvas is lazy-imported inside the studio.
- Engine in `src/lib/decor/` (pure TS, no React or three): schema, `fromV1`/`toV1`, validation (bounds plus AABB collision on the stage plane in cm), history reducer (cap 50), presets from `CATALOG.decor` tags, and spec export. The v1 `Studio` stays the persisted compatibility view, so `studioText`, `whatsappUrl`, `PackageContext.keepDecor` and `submitPackageRequest` keep working; V2 rides along as `selections.studioV2` inside the existing JSON.
- `/studio` is added to `src/apps/customer/routes.tsx` and shares `PackageProvider` state; a `from` query param drives the back link.
- The 2D view becomes React SVG components with pointer-event drag that snaps to anchors (no `dangerouslySetInnerHTML`). Flower types share symbol definitions reused via `<use>`.
- 3D: `frameloop="demand"`, one `InstancedMesh` per flower type, a local `<Environment>` with Lightformers (no CDN HDR), WebGL detection with 2D fallback, a model registry (`procedural | glb`) per object kind, and `data-scene-ready` for checks.
- Preview image: the 2D SVG is rasterized to PNG; 3D uses `gl.domElement.toDataURL` with `preserveDrawingBuffer`. Images stay on the device and are not uploaded, since no storage change is approved.
- Mobile uses the existing `vaul` drawer; styling stays inside the `pkg-scope`/`decor-*` tokens.
- Backend candidates live in `review/decor-studio/` with a PostgreSQL harness, following the existing staged-review rule.
- Tests: vitest for the engine (migration round-trip, history, validation, presets, price split) and the existing `decorStudio.test.ts` unchanged; Playwright screenshots via `verify.py` for 2D/3D at 1280px and 390px.
