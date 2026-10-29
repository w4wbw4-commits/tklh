# Phase 1 auth hardening — review-only candidates

Nothing here is deployed, applied or imported by the app. Files under `supabase/functions/` auto-deploy on edit, so candidates live here instead.

Run unit tests (mocked, no DB, no SMS):
`bunx vitest run --dir review/phase1-auth --config /dev/null` or `bunx vitest run review/phase1-auth --root .` with include override (see below).

## Application order (only after explicit approval)
1. SMS provider secrets set and provider returns an accepted message id. Without this, sign-in by phone code stops (fails closed).
2. Migration `migrations/001_otp_purpose_atomic_consume.sql` via the migration tool, byte-for-byte.
3. Copy `core/otp.ts` → `supabase/functions/_shared/otp.ts`; rewrite `phone-otp` and `partner-auth` to use it (remove `PHONE_OTP_DEV_ECHO`, `devCode`, `updateUserById` in sign-in, returned `password`, unpaginated `listUsers`). Mask phones in `_shared/sms.ts` logs; return message id on accept.
4. Frontend: replace `signInWithPassword(password)` after OTP with `supabase.auth.verifyOtp({ type: "magiclink", token_hash })`.
5. Later, separate approval: remove hardcoded phone list from `auto_grant_primary_admin`; admin grants only by an admin action.

## Rollback
Restore previous function files from git; the migration is additive (new columns default, new function) and can stay.

## Not verifiable now
Atomic RPC under real concurrency, RLS, deployed function versions, real SMS delivery — no isolated database or provider.
