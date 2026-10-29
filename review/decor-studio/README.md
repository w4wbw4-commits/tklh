# Decor studio — backend candidates (review only)

Nothing here is deployed, applied or imported by the app. This folder is outside
`supabase/functions` and the migration folders on purpose (see root `AGENTS.md`).

## What it adds once approved

| File | Purpose |
| --- | --- |
| `migrations/001_decor_studio.sql` | `decor_inventory_items` (per-partner stock: kind, variant, material, colours, size limits, quantity, unit price; `base` rows carry what a catalog kosha already `includes`), `decor_designs` (one per package request, copied atomically from `selections.studioV2` by trigger), `decor_vendor_available(vendor, date)` |
| `migrations/001_rollback.sql` | Drops exactly the objects above; requests keep their design JSON |
| `core/quote.ts` | Pure server pricing: validates the stored design, derives requirements and flower stem counts itself, matches only the partner's active inventory, checks size limits, colours, quantity and date availability. Returns `total: null` unless every line is included or priced. Always `requiresCoordinatorConfirmation: true` |
| `functions/quote-decor-design/index.ts` | Deno function: admin or the assigned partner only; reads design + inventory + availability with the service role; stores `server_quote`. Ignores any client amount |
| `ui/PartnerDesignReview.tsx` | Partner screen: preview regenerated from the design data, spec text, server quote lines |

Access model: guests keep insert-only access to `package_requests`; designs are readable only by
admins and the assigned partner; nobody writes designs or quotes from the browser; partners manage
only their own inventory.

## Tests (isolated only)

```bash
bunx vitest run --config review/decor-studio/vitest.config.ts                 # 6 pricing tests
bash review/decor-studio/harness/start-local-postgres.sh 17 54341              # throwaway local PostgreSQL
REVIEW_DB_URL=postgres://review@127.0.0.1:54341/postgres \
  bunx vitest run --config review/decor-studio/vitest.integration.config.ts    # 7 database tests incl. rollback
tsgo --noEmit -p review/decor-studio/tsconfig.json && tsgo --noEmit -p review/decor-studio/tsconfig.ui.json
(cd review/decor-studio && nix run nixpkgs#deno -- check --no-lock functions/quote-decor-design/index.ts)
```

The harness refuses non-loopback or hosted databases. `bootstrap.sql` recreates only the live shapes
it needs (roles, `has_role`, `vendors`, `vendor_availability`, `package_requests` constraints and
policies, read from the live schema without changes).

## Still missing before go-live (needs separate approvals)

1. Approve and apply 001 (then deploy the function by moving it into `supabase/functions`).
2. Assignment flow: who assigns a design to a partner (admin screen) — not built.
3. Partners must enter real inventory and base `includes`; until then every quote is incomplete.
4. Customer-facing quote display and contract/payment remain unchanged; the payment process is not touched.
5. Preview images are not uploaded (no storage change approved); partners see the preview regenerated from the design data.
