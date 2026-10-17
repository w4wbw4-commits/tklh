# Cinematic Scroll Entrance — Revised Plan (Final Royal Chair Scene)

## Before starting
- The two reference images (arch/aisle scene and royal chair) are not attached to this conversation. Please re-attach both when approving. Production starts only once they are available.
- Only the homepage (`tklh.sa`) gets the entrance. The homepage, booking flow, dashboards, sign-in, database, branding and routes stay exactly as they are.

## Storyboard

```text
Scroll:  0%        20%        45%        60%         80%      88%            100%
         |--- 1 ---|---- 2 ----|--- 3 ----|---- 4 -----|-- 4h --|----- 5 ------|
```

1. Initial entrance (0–20%)
   Wide frontal view down a glossy white aisle. First olive-green fabric arch fills the frame; soft daylight; slow forward push.
2. Through the fabric arches (20–45%)
   Camera glides straight forward under successive arches; fabric edges pass the frame; aisle reflections grow; motion steady and centered.
3. Transition into the white studio (45–60%)
   Passing the last arch, outdoor elements dissolve into soft ivory light. Floor becomes matte white; background becomes clean ivory. Any trees, flowers, garden removed entirely by 60%.
4. Full frontal royal chair (60–80%, hold 80–88%)
   Olive curtains rise into view framing both sides; the chair appears dead-center. Camera advances on the chair's exact center axis and stops with the full chair visible: whole round backrest, gold frame, velvet seat, all four legs, with clear margin above and below. White background visible in the center. Hold with gentle curtain breeze.
5. Curtains open to the homepage (88–100%)
   Front curtain layers gather and draw outward left and right with natural folds bunching; back layers follow slightly later; the homepage appears behind. Chair recedes softly with the studio layer — no black screen, no hard cut.

Before any build work, I will generate one still image per storyboard frame (5 frames) from your references for you to approve visually.

## Asset production plan
1. Reference lock: the chair reference becomes the master. A clean front-facing chair cut-out is prepared from it (edits only, no redesign) and reused in every chair frame, so shape, carving, emerald velvet and gold tone never drift.
2. Keyframes: generate the 5 storyboard stills at the same aspect ratio and camera height, same lens look, same light direction (soft top-left key, warm fill). The arch reference guides frames 1–2; frames 3–5 compose the locked chair into the studio.
3. Final frame built in layers: (a) ivory background + white floor + soft contact shadow, (b) chair cut-out, (c) back curtain layer, (d) front curtain layer — left and right separately.
4. Motion: camera-path video clips generated between consecutive keyframes (start frame = previous keyframe, guided by the next), then joined. Frame 4 is pinned exactly to the approved final still so the ending matches 1:1.
5. Continuity checks: colour-match all clips to one palette (ivory, olive, emerald, antique gold); visual comparison of chair frames against the master; reject and regenerate any clip where the chair rotates, crops or changes.
6. Curtain motion assets: short looping breeze clip for the hold, plus a curtain-opening sequence rendered as frames with real fold bunching (not a flat slide).

## Curtain opening (realistic, not flat panels)
- 3 depth layers per side (front, middle, back), each moving at a different speed and slight delay for parallax.
- Opening frames come from a generated fabric-opening sequence, so folds compress and gather naturally as curtains draw aside.
- On top of that, a light distortion pass bends the curtain edge and adds a small sway, driven by scroll speed.
- Chair and studio stay sharp and unobstructed throughout; curtains never cross in front of the chair before opening.

## Performance strategy (mobile first)
- Device-based frame sets: desktop ~120 frames at 1920w, tablet ~90 at 1280w, phone ~60 at 828w (portrait crop of the same composition, chair still fully visible); chosen by screen size and pixel density.
- Progressive loading: first frame + low-res placeholder load immediately; then frames load in a coarse-to-fine order (every 8th, then every 4th, then all), so scrubbing works early and gets smoother.
- Only a window of frames around the current position is decoded and kept in memory; far frames are released. Hard memory cap on phones.
- Network/device fallback: slow connection, data-saver, or low-memory phones get a short version — final chair still + curtain opening only.
- Reduced-motion users: final chair still, then a simple curtain fade-open, or direct homepage.
- Nothing downloads for visitors who skip or have already seen the intro (remembered per visitor, with a replay option).

## Scroll behaviour
- Fully reversible: scrolling up plays the journey backward at any point until the curtains finish opening.
- Once fully open, the entrance area collapses and the page is anchored so the homepage top stays exactly in place — no jump.
- "Skip intro" always visible; it smoothly jumps to the open state without a jump in the page.

## Technical details
- New self-contained `CinematicEntrance` component mounted before `Hero` in `src/pages/Index.tsx`; no other files' behaviour changes. Existing Preloader is suppressed while the entrance runs so two intros don't stack.
- Sticky full-screen canvas inside a tall scroll container; framer-motion `useScroll` maps progress to frame index and stage.
- Frame cache: ring buffer with `createImageBitmap`, released via `bitmap.close()` outside the window; `IntersectionObserver` + `requestIdleCallback` for staged loading; `navigator.connection` / `deviceMemory` for fallbacks.
- Curtain layers: WebP with alpha per layer; WebGL displacement shader (lightweight, falls back to CSS transforms if WebGL unavailable).
- Completion: measured height removed with `scrollTo` compensation in the same frame to prevent layout shift.
- Assets under `src/assets/entrance/` (desktop/tablet/phone folders). Frames extracted with ffmpeg.

## Approval steps
1. You approve this plan.
2. I produce the 5 storyboard stills from your references; you approve them.
3. Then motion assets and implementation.

## Acceptance
- Final frame: one fully visible, centered, front-facing royal chair, olive sculptural curtains, ivory-white background and floor, no outdoor elements.
- Smooth, reversible scroll playback; natural curtain opening; no scroll jump.
- Works smoothly on mid-range phones; fallbacks in place.
- Homepage and everything else unchanged; no new build errors.
