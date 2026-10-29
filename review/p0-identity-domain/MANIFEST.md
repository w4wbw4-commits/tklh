# P0 identity-domain package — manifest

Inert: nothing under `review/` is imported, deployed or applied.

| File | Target if approved | Purpose |
|---|---|---|
| `functions/_shared/identity-domain.ts` | `supabase/functions/_shared/identity-domain.ts` and `src/lib/identityDomain.ts` (byte-identical) | Official/legacy domain constants, strict email build/parse, paginated user listing, conflict-aware lookup, dual-domain password sign-in |
| `functions/_shared/identity-domain-migrate.ts` | `supabase/functions/_shared/identity-domain-migrate.ts` | Migration planner/runner: dry-run default, IDs preserved, conflicts untouched, verification, guarded rollback |
| `functions/identity-domain-migrate/handler.ts`, `index.ts` | `supabase/functions/identity-domain-migrate/` (temporary) | Admin-only endpoint (bearer validated by auth server + `has_role` admin), origin allowlist, exact confirmation phrase, no PII in output |
| `migrations/004_identity_domain_guard.sql` | migration (gate G3) | Drops fixed-email admin auto-grant trigger; role rows untouched; identical to step 5 of Phase 1B 003 |
| `migrations/005_identity_domain_display_data.sql` | migration (gate G8) | Rewrites copied synthetic emails in `vendor_applications` |
| `live-patch/apply_live_dual_domain.py` | — (refuses the live tree) | Applies the minimal dual-domain change to a copy |
| `live-patch/live-dual-domain.patch` | `phone-otp`, `partner-auth`, `src/lib/phone.ts`, `src/lib/admins.ts`, `src/domain/partner/service.ts`, 2 new shared files | Generated diff of the above |
| `harness/smtp-sink.py` | — | Loopback mail sink for e2e |
| `run-e2e.sh`, `vitest.e2e.config.ts`, `tests/e2e/identity-domain.e2e.test.ts` | — | Real auth server + PostgreSQL + mail sink e2e (9 tests; 9/9 passed) |
| `vitest.config.ts`, `tests/unit/identity-domain.test.ts`, `tsconfig.json` | — | Unit tests (12) and typecheck |
| `REPORT.md`, `FINAL_REPORT.md` | — | Plan, e2e results, OTP exposure assessment, production checklist |

Changes to earlier review packages (still review-only):

| File | Change |
|---|---|
| `review/phase1-auth/functions/_shared/otp-v2/ports.ts` | `SYNTHETIC_DOMAIN` = `phone.tklh.sa`; `LEGACY_SYNTHETIC_DOMAIN` added |
| `review/phase1-auth/migrations/002_…sql` | `otp_v2_account_for_phone` searches both domains; two trusted identities → NULL |
| `review/phase1-auth/tests/unit/flows-handlers.test.ts` | expects official domain |
| `review/phase1-auth/tests/integration/otp-v2-network.db.test.ts` | squat case uses official domain; flaky leak check fixed; 3 P0 tests |
| `review/phase1b/tests/e2e/auth.e2e.test.ts` | "001 adopts squatter" case uses the legacy email (001 only knew it) |
| `review/phase1b/harness/start-local-gotrue.sh` | optional `REVIEW_SMTP_PORT` (default stays a closed port) |

Active app files changed: **none**.
