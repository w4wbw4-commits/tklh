# Cinematic Scroll Entrance — Final Royal Chair Scene

## Notes before starting
- No earlier version of this entrance plan was found in the project, so this plan covers the whole journey (arches + aisle + new final scene).
- The "second uploaded reference image" (the chair) is not attached to this message. Please attach it again when approving so the chair matches it exactly.

## Experience overview

```text
Scroll 0%  ──────────────────────────────────────────────────────────── 100%
 [A] Arches & white aisle   [B] Studio transition   [C] Chair approach   [D] Hold   [E] Curtains part -> homepage
   0–45%                      45–60%                  60–80%               80–88%     88–100%
```

- A: Camera moves forward through olive-green fabric arches over a glossy white aisle (unchanged from the original idea).
- B: Passing the last arch, the outdoor setting fades into a soft ivory-white studio: white floor, soft shadows, gentle cinematic light. No trees, garden or outdoor scenery.
- C: Olive-green draped curtains appear behind and around the chair; the camera glides straight forward along the chair's central axis. No rotation, no side view, no moving behind it.
- D: The camera stops at a framed distance: whole chair visible top to bottom, perfectly centered and symmetrical, curtains framing both sides, white background visible in the middle. Holds briefly.
- E: The two curtain sides slowly part left and right, controlled by scroll, revealing the existing homepage behind them. No black fade, no hard cut.

## Final frame (mandatory)
One royal chair — round backrest, deep emerald velvet, ornate antique-gold carved frame and legs — fully visible, front-facing, horizontally centered, surrounded by sculptural flowing olive-green curtains, on a clean ivory-white background.

## Approach
Real-time 3D cannot convincingly reproduce velvet, gold carving and silk folds on phones, so the scene is built as photoreal imagery driven by scroll:

1. Generate high-quality keyframe images for each stage (arch, aisle, studio, chair approach, final frame), using the chair reference for the chair.
2. Produce a short cinematic camera-path video from those keyframes, then convert it into an image sequence that scrubs frame-by-frame with scroll (forward and backward).
3. The final frame is split into layers: background + chair, left curtain, right curtain. The curtain layers move outward on scroll with a gentle sway, revealing the homepage underneath.
4. A subtle continuous breeze motion is applied to the curtain layers during the hold.

## What stays the same
- Homepage content, sections, routes, booking flow, partner/admin portals, branding and fonts — untouched.
- The entrance only wraps the homepage (`tklh.sa`), not partner or admin domains.

## Accessibility and performance
- "Skip intro" button visible at all times; shown once per visitor (remembered), with option to replay.
- Reduced-motion users see the final frame and a simple curtain opening, or go straight to the homepage.
- Mobile gets a lighter frame set; frames load progressively so the first frame appears fast.
- Search engines and link previews still read the real homepage.

## Technical details
- New `CinematicEntrance` component mounted above `Hero` in `src/pages/Index.tsx`; homepage renders normally beneath it.
- Sticky full-screen canvas inside a tall scroll container; scroll progress (framer-motion `useScroll`) maps to frame index and stage.
- Frames as WebP in `src/assets/entrance/` (desktop ~120 frames, mobile ~60); curtain halves as transparent PNG layers.
- Curtain parting via CSS transforms (translateX + slight skew/rotate) tied to progress 0.88–1.0; container unmounts after completion and scroll position resets to the homepage top.
- Existing Preloader shortened or merged so the two intros do not stack.
- Assets: images via image generation; camera-path video via video generation, then extracted to frames with ffmpeg.

## Acceptance
- Scrolling plays the journey smoothly in both directions.
- Final frame matches the mandatory composition with no cropping of the chair.
- Curtains open to reveal the unchanged homepage.
- Skip and reduced-motion paths work; no new build errors.
