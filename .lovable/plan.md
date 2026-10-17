# Cinematic Entrance — Revised Plan: Chair Arrival, Camera Pullback, TKLH Logo Reveal

The fabric-opening concept is cancelled. The sculptural fabric is one physically connected installation and never splits, detaches or deforms. Frames 05-v8 and 05-v9 are discarded.

## Approved assets (locked)

- Frames 01, 02, 03-v3 — unchanged.
- Frame 04-v8 (`/mnt/documents/storyboard/04-final-royal-chair-v8.jpg`, 1920×1080) — the royal chair composition and the master frame for the pullback.
- Logo: the original TKLH logo file already used by the site (`/tklh-logo-light.png`, the same file the navbar and preloader use on light backgrounds). It is imported as-is — never recolored, regenerated or redrawn.
- Beige: the approved brand beige is the site's paper-cream `#F1EBDD` (`--cream` / `--background` in `src/index.css`). The logo reveal uses exactly this token, so it matches the rest of the brand and stays visually distinct from the ivory-white chair studio.

## Revised storyboard (scroll-driven, 0–100%)

```text
0–20%    Stage 0  Entrance        Frame 01 → 02: approach through the arches
20–45%   Stage 0  Through arches  Frame 02 → 03-v3: last arch, studio transition
45–60%   Stage 1  Chair arrival   Dolly-in to Frame 04-v8, chair centered, hold
60–72%   Stage 1  Hold            Premium pause on the chair (subtle light drift)
72–88%   Stage 2  Pullback        Cinematic dolly-out: chair shrinks, full
                                  installation revealed, fabric stays connected
88–96%   Stage 3  Logo reveal     Crossfade ivory studio → brand beige #F1EBDD,
                                  original TKLH logo fades/scales in, brief pause
96–100%  Stage 4  Homepage entry  Beige/logo crossfade into the real homepage,
                                  entrance overlay releases, scroll continues
```

## Technical motion strategy

1. **Camera pullback without fake 3D claims.** A flat 2D zoom on one image is NOT enough. The pullback is produced as a short depth-based render:
   - Frame 04-v8 is decomposed into depth layers: chair (front), fabric installation (mid), ivory wall/floor (back).
   - A virtual dolly-out is rendered by scaling/translating each layer at different rates (parallax) with slight perspective-correct displacement, producing genuine depth separation — chair recedes faster than the wall, fabric edges stay coherent.
   - Rendered offline to a frame sequence (WebP) or short video per breakpoint; at runtime it plays back scroll-scrubbed like the other stages. No real-time 3D engine needed.
   - The fabric is never cut or morphed: layers move as rigid whole pieces in depth, so the installation stays physically connected by construction.
2. **Additional assets needed:** one layer decomposition of 04-v8 (chair cutout, fabric cutout, clean ivory background plate — background plate inpainted once from the existing ivory pixels). No new AI scene generation; all derived from the approved frame.
3. **Logo preservation:** the logo stage uses the existing `/tklh-logo-light.png` file directly (same asset as the site's own Logo component). Exact original colors, typography and proportions; only opacity + slight scale animation.
4. **Beige:** `#F1EBDD` via the `--cream` token — uniform flat fill, no gradients, no glow, no textures.
5. **Ivory → beige transition:** a slow crossfade (opacity blend over ~8% of scroll) from the final pullback frame to the flat beige field; the two environments stay intentionally distinct — ivory studio first, warm beige second, never mixed decoratively.
6. **Logo sync with scroll:** logo fade-in + scale (0.96 → 1.0) mapped to scroll 88–94%, hold 94–96%, then fade toward homepage 96–100%. Fully reversible with reverse scroll.
7. **Homepage reveal:** the entrance is an overlay above the real, already-rendered homepage. At 96–100% the overlay fades out, revealing the actual page underneath — no duplicate homepage, no black screen, no hard cut, no loading screen. The homepage's own branding is untouched; the logo does not morph into the navbar (kept as a clean crossfade, which is the technically safe option).
8. **Mobile performance:**
   - Pre-rendered frame sequences per breakpoint (desktop ~120, tablet ~90, mobile ~60 frames), progressive loading (every 8th → 4th → all).
   - Ring buffer with `createImageBitmap` + `bitmap.close()`; only frames near the playhead held in memory.
   - `IntersectionObserver` + `requestIdleCallback` preloading; `navigator.connection`/`deviceMemory` fallback to a light static version on weak devices.
   - Skip Intro always visible and remembered; `prefers-reduced-motion` skips the sequence entirely.

## Implementation (only after approval)

- New `CinematicEntrance` component mounted above `Hero` in `src/pages/Index.tsx`; no changes to homepage, dashboards, booking, routes, auth, database, fonts or brand assets.
- Scroll container drives progress 0–100%; on completion the overlay unmounts and scroll position is compensated to avoid jumps.
- Existing `Reveal`/homepage animations untouched.

## Approval gates

1. This plan.
2. The pullback layer decomposition + a short rendered pullback clip for review.
3. Final integration on the site.
