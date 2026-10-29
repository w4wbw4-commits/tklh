# TKLH Kosha Design Studio — Audit and Plan

Audit only. No code has been changed. Implementation starts after approval.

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

## 3. Studio layout

- **Desktop:** full-screen studio. Large preview on the left, settings on the right (RTL), and a toolbar with a 2D/3D switch, camera views (front / angled / top), undo, redo, reset, presets, save, export and "طلب عرض سعر". The current entry cards stay exactly as they are.
- **Mobile (390px):** preview at the top, settings in a bottom sheet with tabs (المسرح، الكنب، الورد، الخلفية، الإضاءة), large touch targets, and no sideways page scrolling.
- The real kosha photo stays visible as "الأساس". Each drawing carries a clear label: "رسم توضيحي" (2D) or "تصوّر ثلاثي الأبعاد أولي" (3D).

## 4. 2D approach

- Rebuild the drawing as separate layers: floor, stage, backdrop, arches, curtains, flower groups, sofa, decorations, lighting.
- Clicking or tabbing to an element selects it and opens its settings.
- Moving is limited to set positions: the sofa moves on a rail that snaps to right/center/left, and flower groups stick to fixed anchor points with a size range.
- With today's choices, the default look matches the current drawing.

## 5. 3D approach

- Loads only when the customer switches to 3D. If the device can't show 3D, it falls back to 2D with a message.
- Stage variants for straight, circular, double arch, classic, modern and royal. Arches, panels, curtains with folds and geometric frames. Flowers are drawn in batches, with a distinct shape for rose, peony, hydrangea and baby's breath.
- Realistic materials (velvet, linen, leather, gold metal, wood). Warm white, neutral white, soft ambient and stage accent lighting, with soft shadows.
- Camera: orbit and zoom with limits, plus three preset views. Touch pinch and drag on phones.
- The scene redraws only when something changes. Reduced-motion turns off camera animations, and image sharpness drops on weaker phones.

## 6. Models and assets

- **Free models (CC0, license checked first):** sofa, side chairs, candle holders and planters from the Kenney furniture kit or poly.pizza. These are simple low-poly shapes.
- **Must be commissioned for premium quality:** a royal/classic stage set, a carved arch, real rose/peony/hydrangea models, and real velvet and gold textures. Until then these stay code-made shapes and carry the prototype label.
- Free CC0 textures (fabric, wood, marble) from Poly Haven or ambientCG, kept small.

## 7. Design data

```text
DesignV2 {
  version: 2, baseKosha, presetId?
  stage:    { type, width, depth, height, floor }
  backdrop: { kind: curtains|panels|arches|geometric, color, material }
  arches:   [{ style, color }]
  sofa:     { shape, color, material, slot, scale }
  flowers:  { groups: [{ type, colors[], density, anchor, scale }], symmetry }
  lighting: { mode: warm|neutral|ambient|accent }
  notes
}
```
- One design object drives both 2D and 3D, so the two views can't drift apart.
- Change history keeps the last 50 steps.
- Every value is checked against allowed ranges.
- Old saved designs open as version 2 automatically, and the current summary text and WhatsApp text keep working.
- Presets come from the 25 real kosha designs (shape and colors taken from their tags).
- Export gives a design sheet (text and JSON) plus a preview image.

## 8. Customer and partner integration (candidate only)

Prepared in the inert `review/` folder and never applied:
- A designs table tied to a request ticket, readable by the customer, admins and the assigned partner only.
- A per-partner decor inventory: item, type, material, colors, dimensions, quantity, price rule, availability.
- A server function that checks the design against the partner's stock and returns the official price; the browser total is ignored.
- A partner view of the design sheet (choices, quantities, colors, sizes, notes, preview).
- Isolated tests for all of the above. Going live needs a separate approval, because it changes the database.

## 9. Risks

- 3D adds roughly 150–250 KB (compressed) of extra download. It loads only when the customer opens 3D.
- Dense flowers on low-end phones: the number of flowers is capped and density lowers automatically.
- Shadows and fabric look are the costliest effects, so mobile gets one light with soft shadows.
- The sandbox has no GPU, so 3D looks, smoothness and touch feel have to be checked on real devices.

## 10. Phases

1. **Design engine:** version 2 data, change history, checks, presets, upgrade of old designs, export, tests.
2. **Interactive 2D:** layered scene, selection, limited moving, keyboard access, visual match with today's drawing.
3. **Studio layout:** desktop split, mobile bottom sheet, toolbar, save/reset/undo/redo, preview image, quote request through the existing request flow (no payment changes).
4. **3D prototype:** lazy loading, fallback, stage/backdrop/flower/sofa shapes, materials, lighting, camera views.
5. **Free models:** download, license check, credits file, swap in the sofa and props.
6. **Partner and server candidates** in `review/` with isolated tests.
7. **Checks:** tests, desktop and 390px screenshots, keyboard, reduced motion, and the existing studio tests still passing.

Not touched in any phase: sign-in/OTP, admin rules, production database, payments, existing bookings, secrets, publishing.

## Decisions needed

1. New choices (stage types, flower types, materials, sizes) have no stock or prices yet. Show them as "يأكد المنسق التوفر والسعر", or hide them until partners add inventory?
2. Keep the studio as a full-screen pop-up (current entry points stay), or also give it its own link such as `/studio`?
3. Approve buying or commissioning premium models later, or stay with free models plus code-made shapes for now?

## Technical details

- React 18 project: `three`, `@react-three/fiber@^8.18`, `@react-three/drei@^9.122`, `@types/three`. The 3D canvas is lazy-imported inside the studio.
- Engine in `src/lib/decor/` (pure TS, no React or three); `useReducer` history; the v1 `Studio` stays readable through `fromV1`/`toV1`, so `studioText`, `whatsappUrl` and `PackageContext.keepDecor` keep working.
- The 2D view becomes React SVG components (no `dangerouslySetInnerHTML`); the 3D view uses `frameloop="demand"`, `InstancedMesh` flowers, a local `<Environment>` with Lightformers (no CDN HDR), and `data-scene-ready` for checks.
- Mobile uses the existing `vaul` drawer; styling stays inside the `pkg-scope`/`decor-*` tokens.
- Backend candidates live in `review/decor-studio/` with a PostgreSQL harness, following the existing staged-review rule.
