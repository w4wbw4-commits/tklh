# Phase 0 baseline + Phase 1 review package — report (2026-10-29)

> **Superseded in part by `PHASE1B_REPORT.md` (2026-10-29):** risks 4 (registration enumeration) and 5 (per-phone-only limits) below are addressed by candidate migration 002 and the updated flows; the admin proposal in section 8 is implemented as candidate migration 003.

Scope: review-only. No deploy, no publish. No production schema, data, auth, role, password, or secret change. No SMS, email or payment calls. All database reads against the live backend were read-only catalog/count queries, and no PII was output.

## 1. Baseline (re-run in this turn, not reused)

Commit at start: `109b63d2`. Git state is auto-committed by the platform after each message, so `git status` is empty after each step.

| Check | Command | Result |
|---|---|---|
| Production build | `vite build --outDir /tmp/...` | exit 0, 4449 modules (chunk-size warning only) |
| Typecheck app | `tsgo --noEmit -p tsconfig.app.json` | exit 0, 0 diagnostics |
| Typecheck node | `tsgo --noEmit -p tsconfig.node.json` | exit 0, 0 diagnostics |
| Unit tests | `vitest run` | exit 0, 7 files, 43/43 |
| Lint (start of turn) | `eslint .` | exit 1: 9 errors, 45 warnings (1 error was in the previous review test file) |
| Lint (end of turn) | `eslint .` | exit 1: **8 errors, 45 warnings, all outside `review/`** |

The 8 remaining lint errors are pre-existing and were not changed:

| File | Line | Rule |
|---|---|---|
| `VendorCalendar.tsx` | 269 | `no-explicit-any` |
| `useMarketPrices.ts` | 45 | `no-explicit-any` |
| `lazyWithRetry.ts` | 11 | `no-explicit-any` |
| `Index.tsx` | 24 | `no-explicit-any` |
| `ui/command.tsx` | 24 | `no-empty-object-type` |
| `ui/textarea.tsx` | 5 | `no-empty-object-type` |
| `decorStudio.ts` | 35 | `prefer-const` |
| `tailwind.config.ts` | 173 | `no-require-imports` |

The 45 warnings break down as: 20 `react-refresh/only-export-components`, 14 `react-hooks/exhaustive-deps`, 11 unused eslint-disable directives.

## 2. Observed vs unavailable production evidence

**Observed (read-only):**

- **Migration ledger**
  - `supabase_migrations.schema_migrations` has 56 rows; the latest is `20260820150337`.
  - The repo has 56 files, but 38 version stamps differ from the ledger by 1–2 s, so the files can't be mapped 1:1 by version.
  - The repo-only `20260925005200` has live objects present (`validate_vendor_week_prices`).
- **Drizzle ledger:** `drizzle.__drizzle_migrations` has 35 rows against 32 journal entries in the repo. The 3 extra rows are unexplained; hashes were not compared.
- **Live objects from recent changes:** `record_booking_payment` (0031) and `vendor_category='other'` (0030) are present.
- **`phone_otp_challenges`**
  - 7 columns, as in `harness/bootstrap.sql`.
  - 67 rows, 0 unconsumed and unexpired at read time.
  - RLS enabled with no client policies.
- **Secrets (names only):** only `LOVABLE_API_KEY`. `PHONE_OTP_DEV_ECHO` is unset, so if the deployed functions match the repo, `send` returns `devCode` (`?? "true"` default). No SMS provider, no `OTP_PEPPER`.
- **Live PostgreSQL version:** 17.6.

**Unavailable:**

- The deployed function source or version: no read-only tool exposes it, and functions were not invoked.
- The published frontend bundle (not fetched this turn).
- Backups and point-in-time recovery: not visible from the sandbox.

## 3. Deploy behaviour (evidence, not assumption)

- **Platform guidance:** Lovable-managed edge functions deploy automatically when edited by the agent.
- **Lovable Git-sync docs:** on Lovable Cloud, a repo push never deploys functions, and migration files are never applied by sync; only the migration tool applies them.
- This was not tested empirically, because testing it would itself be a deploy.
- Either way, the package lives in an inert path, and `AGENTS.md` now says that without claiming one fixed mechanism.

## 4. `previewAuthStorage.ts` provenance

- **Who changed it:** commit `63ca51f1` (2026-10-29 13:59:08Z, `gpt-engineer-app[bot]`, "Work in progress"). It touches only `src/integrations/supabase/previewAuthStorage.ts`.
- **When:** before this remediation's first commit (`704b3e83`, 14:00:22Z).
- **What it is:** the file header says it is auto-generated. The diff is a platform broker refactor (typed storage interface, `ancestorOrigins` handling).
- No agent tool call in this work wrote to it. It was not reverted, and nothing in this package depends on it or modifies it.

## 5. What the package contains

- **SQL (`migrations/001_phone_otp_v2.sql`)**
  - Issuance is serialised per phone with `pg_advisory_xact_lock`.
  - Limits: 5 per hour per phone (failed deliveries included), 60 s cooldown.
  - A newer challenge supersedes the previous one, and a partial UNIQUE index (`phone, purpose`, live v2) guarantees only one usable challenge.
  - Delivery status is one of `pending`, `accepted`, `rejected`, `unknown`, `suppressed`; only `accepted` can be verified.
  - Verification is row-locked (`FOR UPDATE`) and returns its result instead of raising, so the attempt increment always commits.
  - Limits on use: 5 attempts, 5 min expiry, one successful consumption. The code hash is wiped on every terminal state.
  - Account binding resolves through `auth.users` by the synthetic identity email, never through `profiles.phone`.
  - All functions are `SECURITY DEFINER`, use `search_path=''`, and are EXECUTE-revoked from PUBLIC/anon/authenticated (granted to `service_role` only).
- **Server code**
  - Strict validation: allow-listed keys, 2 KB body cap, exact regexes, control/bidi characters rejected.
  - Origin allow-list; every response is `Cache-Control: no-store`.
  - Logs carry masked phones only and no raw errors.
  - Code generation is uniform (rejection sampling). The code hash is HMAC-SHA256 with the pepper, a per-challenge salt, purpose and phone.
  - Fails closed on a missing provider or pepper, before any database row is written. A provider reject or timeout retires the challenge but keeps the row for rate limits.
  - No password is set, changed or returned on sign-in. A customer gets a one-time `tokenHash` instead.
  - Partner register creates the identity with the partner's password, and a unique email makes this race-safe. Partner reset changes the password only for the account bound at issuance. A reset request for an unknown number returns the same generic response and sends nothing.
- **Frontend candidate (`ui/frontend.patch`)**
  - Removes every `devCode`/temporary-code path (and deletes `TempOtpNotice`).
  - Sends `challengeId` back with the code and exchanges `tokenHash` through `verifyOtp`.
  - Recovery messages are generic. New error messages are added in both languages.

## 6. Test evidence (this turn)

| Suite | Result |
|---|---|
| Review unit (`vitest --config review/phase1-auth/vitest.config.ts`) | exit 0, 3 files, 28 tests |
| Review typecheck (`tsgo -p review/phase1-auth/tsconfig.json`) | exit 0, 0 diagnostics |
| Deno check of the 2 entrypoints (Deno 2.6.10) | exit 0; checks `rpc` and `auth.admin` against supabase-js 2.57.4 |
| Review lint | exit 0, 0 problems |
| Integration on isolated local PostgreSQL **16.13** | exit 0: 18 passed + 1 BLOCKED-marker skipped |
| Integration on isolated local PostgreSQL **17.9** | exit 0: 18 passed + 1 skipped |
| Integration without `REVIEW_DB_URL` | 18 skipped + 1 "BLOCKED" marker |
| Frontend candidate (in a `/tmp` copy) | typecheck exit 0; vitest 43/43; eslint on 6 changed files exit 0; vite build exit 0 |

- Review lint rule note: 1 `no-control-regex` was fixed with a scoped disable, because rejecting control characters there is intentional.
- **Isolated database:** a disposable server on 127.0.0.1, created by `harness/start-local-postgres.sh`, free and not hosted. The harness refuses non-loopback or Supabase-looking targets.
- **Integration tests run the real candidate flows against the real candidate SQL**, over separate connections. They cover:
  - legacy codes unusable
  - single use
  - 12 concurrent valid verifies → exactly 1 success
  - 15 concurrent wrong codes → exactly 5 attempts, then locked
  - attempts persist across calls
  - 10 concurrent sends → 1 issued, 9 cooldown, 1 live row
  - supersede on resend
  - hourly cap including failed deliveries
  - reject and timeout → no usable challenge
  - expiry, wrong purpose, wrong phone
  - account replaced after issuance → rejected
  - unknown-number reset suppressed
  - register races
  - session failure after consumption → no reuse, no password call
  - anon/authenticated denied EXECUTE and SELECT; functions hardened
- **Unit tests use a scripted stub store.** It returns preset outcomes and does not re-implement the SQL, so the unit tests prove orchestration and the HTTP contract only, not atomicity.
- **Patch apply-check:** `git apply --check` is blocked in this sandbox. The patch is produced by `ui/apply_ui_candidate.py`. Every replacement must match exactly once or the script aborts, and the generated tree is what was built and tested.

## 7. Known risks and blockers (unresolved)

1. **No SMS provider.** Applying the package makes customer code sign-in and partner register/reset unavailable (503) until P1 and P2 are done. Customers have no password fallback.
2. The `generateLink`/`verifyOtp` token-hash exchange is unvalidated against the deployed auth version. Its expiry follows the auth OTP-expiry setting, which was not read.
3. The local stubs model only `auth.users(id, email, deleted_at)`. Real auth triggers (`handle_new_user`, the admin auto-grant trigger) and profile RLS are not in the harness.
4. Partner register still returns `409 phone_exists` when sending the code (an enumeration oracle, kept for existing UX). Reset for an unknown number is generic, but its response time differs (no SMS call).
5. Limits are per phone only; there is no per-IP or global cap (P4).
6. A delivery timeout (`unknown`) retires the code, so the user may receive an SMS whose code no longer works and has to request a new one.
7. If auth rejects a partner's password as breached (HIBP), the code is already spent and the partner needs a new one.
8. The adapter's `from("profiles")` typing is a cast (supabase-js generics are too deep to check structurally). Only `select`, `eq`, `maybeSingle` and `upsert` are used.
9. Deployed function versions, the published frontend, the 3 extra Drizzle ledger rows, and backups remain unverified.

## 8. Admin role provenance (read-only audit; no change made)

- **Counts only:**
  - 5 `admin` rows in `user_roles`.
  - 4 belong to identities in the hard-coded list in `auto_grant_primary_admin`.
  - 1 belongs to a non-phone identity.
  - 0 orphan rows.
- The trigger `trg_auto_grant_primary_admin` on `auth.users` is present. It grants `admin` + `vendor` to those 4 phone identities when the account is created.
- `user_roles` has no `granted_by` or reason column, so the actor behind each grant cannot be reconstructed from the database.
- `src/lib/admins.ts` holds a client-side phone list that is used only as a redirect hint. Authority is enforced by `has_role` and RLS.
- **Transition proposal (prose only, separate approval):**
  1. Add an append-only `role_grants_audit` table (actor, target, role, reason, at), written by a service-role-only function.
  2. Record the current 5 grants as "pre-audit".
  3. Replace the trigger's hard-coded list with explicit admin-initiated grants.
  4. Remove the client hint list last.

## 9. Files

- `migrations/001_phone_otp_v2.sql`
- `functions/_shared/otp-v2/{http,crypto,sms,ports,flows,adapters,deps}.ts`
- `functions/phone-otp/{handler,index}.ts`, `functions/partner-auth/{handler,index}.ts`
- `harness/{bootstrap.sql,db.ts,start-local-postgres.sh}`
- `tests/unit/{http-crypto-sms,flows-handlers,harness-guard}.test.ts`, `tests/integration/otp-v2.db.test.ts`
- `ui/{apply_ui_candidate.py,frontend.patch}`
- `tsconfig.json`, `vitest.config.ts`, `vitest.integration.config.ts`, `MANIFEST.md`, `REPORT.md`

## How to re-run

```text
bunx vitest run --config review/phase1-auth/vitest.config.ts
tsgo --noEmit -p review/phase1-auth/tsconfig.json
(cd review/phase1-auth/functions && nix shell nixpkgs#deno -c deno check --no-config phone-otp/index.ts partner-auth/index.ts)
bash review/phase1-auth/harness/start-local-postgres.sh 17 54330
env -u PGHOST -u PGPORT -u PGUSER -u PGPASSWORD -u PGDATABASE -u PGSSLMODE \
  REVIEW_DB_URL=postgres://review@127.0.0.1:54330/postgres \
  bunx vitest run --config review/phase1-auth/vitest.integration.config.ts
```
