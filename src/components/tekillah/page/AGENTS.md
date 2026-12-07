# Inner customer pages

- Inner customer pages are built from `PageShell`/`PageHero`/`PageSection`/`PageCta` (`src/components/tekillah/page`, styles `.tk-page` in `src/styles/pages.css` on top of the homepage tokens), with their texts as `[ar, en]` pairs in `src/design/pages.ts`, so every page shares the homepage rhythm; `/packages` shows `PackagesStage` (price file) and `PlatformPackages` stays in the repo unused.
- The public provider page gets its price and add button only from `providerOffer` (`src/lib/providers/publicOffer.ts`), which resolves a price-file item and never reads the provider's own prices; provider free text passes through `stripContacts` so no phone, e-mail or link is shown.
