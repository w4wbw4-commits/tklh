
- Partner portal text uses `L(ar, en)` from `src/i18n/bilingual.ts`, and the page reloads on language change in the partner portal — so module-level labels re-evaluate in the new language.
- Catalog package pricing is a pure typed module with a separate shared context initialized from the existing pending-plan snapshot; keep the wizard unchanged for phase 1.
- Catalog request submissions use a domain service and insert-only guest access; only server-validated admins can read requests, and all amounts remain preliminary until coordinator confirmation.
- Catalog package styling is scoped to the added experience using global semantic tokens and dedicated fonts so existing content and typography stay unchanged.
- Decor choices share the package context across the wizard and package page; studio edits commit only on save, and guest call linking is validated atomically by a database trigger with an unguessable token.

- Intelligent package matching runs in a server-only Cloud function through the AI SDK Responses adapter; validated local parsing and catalog-only ranking remain the fallback, and the wizard shares package state without replacing its first three steps.
- Matching gateway access denials are persisted server-side and guest requests are rate-limited before calling AI to prevent repeated billing.
- Single-service search derives listings from the shared catalog and pricing functions; add-to-package updates shared state before navigation and uses a consumed service query parameter to open the corresponding sheet without resetting selections.
- Backend changes awaiting approval are staged in `review/` (outside `supabase/functions` and the migration folders, imported by nothing) so they cannot be deployed or applied by accident; how and when Lovable deploys function edits depends on the workflow, so never stage unapproved code in the live paths.
- The kosha studio keeps one versioned design model (`src/lib/decor`, pure TS) that both the 2D SVG editor and the lazy-loaded 3D preview draw from via `layoutScene`, so the views cannot drift; the older V1 studio object stays the persisted compatibility view for summaries, receipts and WhatsApp, and the full design rides alongside it in the existing request selections.
- 3D objects go through one model slot per kind (`three/modelRegistry.ts`) and textures load without suspending, falling back to procedural ones, so premium models or failed downloads never break the preview.
