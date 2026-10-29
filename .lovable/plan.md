# Phase 0 baseline and Phase 1 (OTP/auth hardening) safe workflow

## Phase 0 results (read-only, run this turn)
- Commit: `f3bfc092` (2026-10-17). `git status` clean — preview source = last commit.
- Published vs source: published frontend not re-fetched this turn; earlier audit found published Checkout still contained the old MOCK flow. Unverified now.
- Deployed function versions: not observable from the sandbox. Assume deployed = repo is UNPROVEN.
- Migrations: repo has `supabase/migrations/*` (latest `20260925005200_...`) and drizzle `0030`, `0031`. Live schema includes `phone_otp_challenges` (no `purpose` column; RLS denies all client access).
- Local checks: vitest 43/43 pass (exit 0); typecheck exit 0; eslint exit 1 (errors + warnings, 11 auto-fixable). Build not re-run this turn (last run exit 0).
- Isolated DB: none available. No local Postgres/Supabase stack; the only DB is the shared Cloud instance serving preview AND production. No drafts DB provisioned. Integration tests against a real DB are therefore BLOCKED.
- Backups: no backup/PITR evidence readable from the sandbox; unverified.

## Deploy/apply behaviour (decisive)
- `supabase/functions/**` — Lovable-managed functions deploy automatically on edit. Editing `phone-otp`, `partner-auth` or `_shared/*` = production deploy. FORBIDDEN in this mandate.
- `supabase/migrations/**` and `drizzle/migrations/**` — not applied by file edit; only applied by the migration tool. Still kept out to avoid accidental application / byte-identical replay later.
- `src/**` — reaches the preview immediately (shared backend), not the published site until Publish. Frontend auth UI edits would call current live functions; treat as non-isolated.

## Safe workflow
1. Create inert directory `review/phase1-auth/` (outside `supabase/`, `src/`, `drizzle/`), excluded from tsconfig/vite/vitest default includes:
   - `functions/phone-otp.ts`, `functions/partner-auth.ts`, `functions/_shared/otp.ts`, `functions/_shared/sms.ts` (candidates, not imported anywhere)
   - `migrations/001_otp_challenge_purpose_atomic.sql` (candidate, NOT applied)
   - `tests/*.test.ts` — pure-logic unit tests with mocked Supabase admin client and mocked SMS, run explicitly via `bunx vitest run review/phase1-auth/tests`
   - `MANIFEST.md` — exact target path per file, order, preconditions (SMS secrets set, frontend flow switched), rollback, and verification checklist for later approved application.
2. No changes to `src/` auth UI in this phase (they would hit live functions); UI candidate diffs go in `review/phase1-auth/ui/` as patches.
3. Report only unit-test results; label DB/integration behaviour as unverified.

## Current issues to fix (from source this turn)
- `phone-otp/index.ts:109-110` and `partner-auth/index.ts:107-112`: `PHONE_OTP_DEV_ECHO` defaults to "true" → `devCode` returned when no SMS provider.
- `phone-otp/index.ts:153-222`: sets a random password on the user (`updateUserById`) and returns `password` to the browser.
- `phone-otp/index.ts:155`: `listUsers()` unpaginated (first page only) → wrong/missing account match at scale; `partner-auth:78` single page of 1000.
- Challenge consume is read-then-update (non-atomic): attempts race, double consume possible; no `purpose` binding (signin vs register vs reset share codes).
- `_shared/sms.ts`: logs phone in plaintext when unconfigured; "delivered" not tied to provider acceptance.
- `partner-auth` reset-password mutates password from OTP alone (keep, but bound to purpose=reset + account).

## Phase 1 candidate design
- Fail closed: if SMS not configured or provider does not return an accepted status/message id → 503 `sms_unavailable`, no challenge kept, no code in any response. Remove dev echo entirely.
- Challenge: add `purpose` (signin|register|reset) and `user_id` binding; hash with per-challenge salt; TTL 5 min; resend cooldown 60 s; max 3 sends/phone/hour; max 5 verify attempts.
- Atomic consume via SECURITY DEFINER RPC `consume_phone_otp(_phone,_purpose,_code_hash)` using `UPDATE ... WHERE consumed_at IS NULL AND expires_at>now() AND attempts<5 RETURNING` (increment attempts in same statement), execute granted to service_role only.
- Session without password mutation: after verify, `auth.admin.generateLink({type:'magiclink'})` → return only `hashed_token`; client calls `verifyOtp({type:'magiclink', token_hash})`. No password ever returned or changed.
- Account lookup: paginated loop over `listUsers` (perPage 1000 until empty) via helper; prefer profile phone index lookup first.
- Recovery compatibility: partner reset keeps password flow, requires purpose=reset challenge; customer accounts keep synthetic-email identity unchanged.
- Admin role provenance: candidate migration replaces hardcoded phone list in `auto_grant_primary_admin` with no-op + audit note; admin grants only via explicit admin action (documented, not applied).
- Logging: mask phones (last 2 digits), never log codes/tokens.

## Tests (unit, mocked, runnable now)
- no `devCode`/`password` keys in any response, both functions
- missing SMS config → 503 and no challenge persisted
- provider non-accept → 503
- wrong purpose code rejected; expired rejected; 6th attempt rejected; resend inside cooldown rejected
- paginated lookup finds user on page 3
- session response contains only token_hash, no password call made (`updateUserById` never invoked in signin)

## Blockers
- No isolated DB → atomic RPC and RLS cannot be integration-tested.
- No SMS provider/secrets → real delivery path unverifiable; production would fail closed (customer/partner OTP sign-in stops working) once applied — needs your decision before application.
- Deployed function versions and published frontend parity unverified.

## Status (2026-10-29, review-only package delivered)
- Candidates, SQL, frontend patch, harness and tests: `review/phase1-auth/` (see `REPORT.md`, `MANIFEST.md`). Nothing deployed, applied or published.
- Isolated DB became available as a disposable local PostgreSQL (16.13 and 17.9); integration suite 18/18 on both.
- Still blocked: SMS provider + `OTP_PEPPER` secret, validation of the token-hash session exchange on an isolated auth backend, per-IP cap decision, customer fallback while OTP is down. Admin role grants untouched (audit + prose proposal only).
