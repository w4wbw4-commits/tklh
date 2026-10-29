# Phase 1B — authentication validation and production readiness (2026-10-29)

Scope: review-only. Nothing was deployed, published, applied, or configured. No production schema, data, auth setting, role, password or secret was changed. No SMS, email or payment was sent. Live database access was read-only catalog/count queries; no personal data is reproduced here (admin phone numbers are referred to as "the 4 listed identities").

Commit at end of work: `7c981576`. Since the Phase 1 baseline (`109b63d2`) the only change outside `review/` is the earlier one-line `AGENTS.md` correction; `src/`, `supabase/` and `drizzle/` are untouched.

## 0. Verdict

**NO-GO for production.** The candidate package is now validated far more deeply, but go-live is blocked by:

1. **P0 — unregistered identity domain (new finding).** Every phone account (31 of 33, including the 4 listed admins) is an email identity at `@phone.tekillah.app`. The `.app` registry has no record of `tekillah.app` (RDAP 404, DNS NXDOMAIN, checked 2026-10-29). The admin phone numbers, and so their identity emails, ship in the public JavaScript bundle (`src/lib/admins.ts`, verified in a fresh build). Anyone who registers that domain and points mail at it could receive password-recovery or magic-link emails for those accounts, admins included. **Not exercised**, because that would send emails. **Owner action, today:** register `tekillah.app`, publish a null MX (`MX 0 .`, RFC 7505) and `v=spf1 -all`. No code change is needed for this step.
2. **P0 — no SMS provider and no `OTP_PEPPER`.** The candidate fails closed (503), so customer code sign-in and partner register/reset would stop.
3. **P0 (carried over) — the live functions** return `devCode` by default if the deployed copy matches the repo. The deployed version is still not observable.
4. **Open validation — magic-link token-hash exchange** (section 1.3).
5. **Unread live auth settings:** sign-up enabled or not, email auto-confirm, secure email change, email OTP expiry, JWT expiry.

## 1. Session exchange validation

### 1.1 Environment

A real auth server ran on loopback: Supabase Auth (GoTrue) **2.180.0**, from nixpkgs `gotrue-supabase`, with its own migrations. It used real PostgreSQL **17.9**, also on loopback, plus a replica of the live `handle_new_user`, `has_role`, `user_roles` policies and grants, and the candidate SQL.

The JWT secret is random per run, and SMTP points at a closed loopback port. Two configurations ran:

| Server | Sign-up | Email auto-confirm | Purpose |
|---|---|---|---|
| STRICT | disabled | off | The recommended production settings |
| OPEN | enabled | on | The worst case (live values unread) |

Run with `review/phase1b/run-e2e.sh`. The harness refuses non-loopback targets, and the database is recreated on every run.

### 1.2 Results (16 passed, 1 BLOCKED-marker skipped)

| Requirement | Result on the real auth server |
|---|---|
| Correct identity binding | Partner register creates exactly `<phone>@phone.tekillah.app`: confirmed, with the service-only `app_metadata.tklh_identity = phone_v2` marker and the `customer` role only. The JWT `sub` equals that user. The next challenge for that phone is bound to the same account id. |
| One-time use / replay of codes | Proven earlier on PostgreSQL (12 concurrent valid verifies → 1 success). It was re-run this turn on top of 002. |
| Duplicate-account prevention | 8 concurrent creates of one identity → exactly 1 account. **Real contract found:** concurrent losers get **500 `unexpected_failure`**, not `email_exists`; only a sequential duplicate gets 422 `email_exists`. Before this fix, a race loser's sign-in failed with its code already spent. `flows.ts` now re-resolves through the trusted rule on both outcomes. Concurrent customer sign-in plus partner register for one new phone → 1 account. |
| Session persistence | A fresh client with the same storage restores the session, and `getUser` validates it server-side. |
| Refresh | Rotation issues a new refresh token. Observed 2.180.0 semantics, outside our control:<br>• A replay of the **direct parent** of the active token is accepted even after the 10 s reuse window, and returns the active token.<br>• A replay of an older token is rejected (`refresh_token_already_used`), but the **token family is not revoked**: the active token keeps working. |
| Logout | The refresh token is revoked and `/user` returns 403. The access JWT stays cryptographically valid until `exp`, so the data API keeps accepting it for up to the JWT expiry (3600 s in the test; live value unread). |
| Partner reset | The new password works and the old one fails. The admin password update revoked the account's other sessions (`RESET_OTHER_SESSION_SURVIVES false`). |
| Customer / partner role isolation | `user_metadata` such as `{role:"admin"}` grants nothing. A user's `updateUser` changes only `user_metadata`; `app_metadata` (the marker) is not user-writable. Registration never grants `vendor`. The JWT `role` is `authenticated`. |
| Customers have no usable password | The auth server stores a hash of a server-generated random secret, so password login fails for every guess. |
| Sign-up disabled | Public sign-up is refused while admin-created identities still work, so the candidate flows run with sign-up disabled. |

### 1.3 Not validated: magic-link token-hash exchange (`generateLink` → `verifyOtp({token_hash})`)

The agent platform blocks agent-run tooling that mints sign-in links with the service role, and it fired on a local-only command. The block was respected, not worked around. The e2e suite replaces only that one call with a marker and asserts it is reached exactly once.

**A person must validate it on an isolated draft backend:**

- the token is single use, and a replay fails;
- expiry equals the "Email OTP expiration" setting;
- the token is bound to the right user;
- no email is sent;
- it works with sign-up disabled;
- the token hash never appears in logs.

**Alternative design (decision):** native phone sign-in with a custom "Send SMS" hook. The auth server would issue codes and sessions, so no admin-minted link would be needed. Whether Lovable Cloud supports a custom SMS hook, and how the 31 email-shaped phone identities would migrate, is unverified.

## 2. IP-based abuse protection (candidate, isolated)

**New files:** `functions/_shared/otp-v2/net.ts` and `migrations/002_otp_v2_network_limits_and_identity.sql`. `flows.ts` and both handlers were extended.

**Proxy headers:**

- `X-Forwarded-For` is read from the **right**: the client is the N-th entry from the right, where N = `OTP_TRUSTED_PROXY_HOPS` (default 1, range 1–5). Left entries are attacker-controlled and ignored.
- `CF-Connecting-IP` is used only when `OTP_TRUST_CF_CONNECTING_IP=true`. `X-Real-IP` is never used.
- Parsing is strict (IPv4 / IPv6 / mapped IPv4; brackets and ports handled; zone ids rejected).
- A missing or invalid header means an "unknown" network, which gets one strict shared bucket. This fails safe, not open.
- **The real N for the hosted runtime is unknown.** Measure it once on an isolated deployment with `describeForwarding()`, which reports counts only.

**Limits.** These are atomic fixed-window counters in SQL. A check stops at the first denial, and network checks run **before** the per-phone budget, so an abusive network cannot burn a victim's hourly budget.

| Action | Key | Limit |
|---|---|---|
| send | host (IPv4 /32, IPv6 /64) | 10 / h |
| send | network (IPv4 /24, IPv6 /48) | 40 / h |
| send | phone + host | 3 / h |
| send | global | 300 / 10 min and 2,000 / day (SMS cost ceiling) |
| send | unknown address (shared) | 30 / h |
| verify | host / network / phone + host | 30 / 120 / 10 per 10 min |
| verify | unknown address (shared) | 60 / 10 min |
| (Phase 1, kept) | per phone | 5 sends / h, 60 s cooldown, 5 attempts per code, 5 min expiry |

Saudi mobile numbers only (`+9665…`), which limits international SMS-pumping fraud.

**Privacy:**

- The database stores only HMAC-SHA256(`OTP_PEPPER`, "net-v1|…") digests. The phone + host key is sha256 over the peppered digest.
- Logs carry a 12-hex tag at most.
- `otp_v2_security_events` holds tags only, is readable by admins only, and is kept 30 days; rate buckets are kept 2 days.
- Rotating the pepper resets the buckets.

**Tested on isolated PostgreSQL 17.9** (all with genuine concurrency):

- 25 concurrent sends from one host → exactly 10 SMS.
- 50 sends from one /24 → 40.
- Combined phone + host → 3 then blocked.
- Attacker host blocked before touching the victim's budget.
- Unknown bucket 30 → blocked.
- Verify cap: 32 guesses → exactly 30 counted, and denials do not consume attempts.
- Global breaker exact at 300.
- No phone numbers or addresses in stored keys.
- New functions are not executable by anon or authenticated users.

## 3. Partner account enumeration

| Surface | Live today | Candidate |
|---|---|---|
| Register: send code | `409 phone_exists` (`partner-auth/index.ts:87`) | Same 200 response as a real send. The owner gets a no-code SMS: "already registered, sign in or use Forgot password". |
| Reset: send code | `404 no_account` (`partner-auth/index.ts:88`) | Generic 200, and nothing is sent |
| Timing of send-code | Differs | Every send response is padded to `OTP_SEND_MIN_MS` (default 1500 ms) |
| Register: verify | — | `account_exists` only after a valid code, which only the phone owner holds |
| Password login | Same error for unknown vs wrong | Same error text and code (verified). **Residual timing gap:** unknown ≈ 3 ms vs wrong password ≈ 100 ms locally (password hashing). This is auth-server behaviour; it can be reduced only by the auth server's rate limiting or a padded login proxy (not recommended now). |
| Pre-registration (account squatting) | Possible if sign-up is enabled | **Demonstrated on OPEN with the 001 rule:** the squatter's account is adopted. 002 adopts only identities that are confirmed, not banned, and either created before the cut-over or carrying the service-only marker. The victim then fails closed with an `identity_conflict` event. The primary control is **disabling public sign-up**: the app never calls it, since `signUpWithPassword` is unused. |

The UI candidate shows the same message in both cases ("we sent an SMS; if this number is registered, the message explains how to sign in").

## 4. Admin privileges

**Current state (read-only):**

- **Role rows:** 5 `admin` rows, 4 of them on the listed synthetic identities. All 4 listed identities exist and hold admin.
- **Auto-grant trigger:** `trg_auto_grant_primary_admin` fires on `INSERT OR UPDATE OF email` on the auth users table and grants `admin` + `vendor`.
- **Client allowlist:** the same list drives the UI in 4 files (`RoleSwitcher`, `Navbar`, `users/service.ts` self-heal, the `Auth.tsx` redirect) and ships the phone numbers publicly.
- **`user_roles` access:**
  - one `FOR ALL` admin policy;
  - `anon` and `authenticated` hold **all** privileges, including `TRUNCATE`, which row security does not cover (not reachable through the data API);
  - `VendorProfileForm.tsx:317` attempts a client insert of `vendor` that row security always refuses (harmless).

**Demonstrated escalation (isolated):** updating a user's email to a listed identity, by any path that completes an email change, grants `admin` + `vendor`. Today the 4 identities are claimed, so this would need an account deletion or rename. Combined with P0 #1, a domain owner could complete such an email change.

**Candidate `migrations/003_admin_role_governance.sql`** (separate approval):

- An append-only `role_grants_audit` with one `baseline` row per existing grant. No grant is removed.
- A guard trigger lets admin rows change only through `admin_grant_role` / `admin_revoke_role`. Those require an admin caller and a reason, are audited, serialise revocations and block removing the last admin. All other paths (service role, other definer functions, a re-created auto-grant) are refused.
- Client write access is removed. Reads are unchanged, and customer/vendor grants by `handle_new_user` and partner approval keep working (audited as `system`).
- The auto-grant trigger and function are dropped.

It was tested on the real auth server; every row in the table above passed. Its UI pair is `review/phase1b/ui/admin-ui.patch`: role checks come from the database only, and `src/lib/admins.ts` is deleted. Built in a copy, the bundle contains none of the 4 numbers.

**Transition order:**

1. Fix P0 #1 (the domain).
2. The owner confirms the 5 admins are legitimate and that at least 2 remain.
3. Apply 003.
4. Publish the admin UI patch.
5. Verify read-only: baseline rows = 5, the trigger is gone, a non-admin insert is refused.

- **Break-glass:** a reviewed migration that sets `tklh.admin_role_change = 'break_glass'` locally.
- **Rollback:** `003_admin_role_governance_ROLLBACK.sql` restores the previous policy and grants. It keeps the audit, and never restores the auto-grant.

## 5. Migration compatibility (read-only)

Tool: `review/phase1b/migration-audit/compare.py`. It uses ledger snapshots (versions + hashes only).

**Supabase ledger (56 rows vs 56 files):**

- **Content:** 55 rows match a file's content.
  - 18 have the same version.
  - 37 differ by **1–2 seconds** (in the tool's raw output the deltas show as 1, 2, 41 and 42; 41/42 are a minute rollover, still 1–2 s). This is a naming-time skew, not drift, but it means `db push` / repair by version would mis-pair the files.
- **Ledger-only `20260706123804`:** `ALTER TABLE events ADD COLUMN event_days`. Its file was deleted by an editor revert (`9c03a627`), but the column is still live and in `types.ts`, and no repo migration creates it.
- **Repo-only `20260925005200`:** byte-equivalent to drizzle `0015`, applied through the drizzle ledger. It is idempotent (`CREATE OR REPLACE` + `DROP TRIGGER IF EXISTS`).

**Drizzle ledger (35 rows vs 32 journal entries):**

- All 32 files match their ledger hash exactly.
- The 3 ledger-only rows were matched by content hash to deleted files in git history:
  - id 2: an earlier `0001_add_vendor_vat_number`, commit `5f728900^`;
  - ids 5–6: `0003_add_section_aware_availability` and `0004_complete_section_availability_sync`, deleted by revert `2261a404`.

**Schema drift:** every live function, table, policy, enum value and column was searched for in the repo migrations. Live objects with no creating migration:

- `events.event_days`;
- `sync_deleted_booking_availability()`, created only by the deleted drizzle 0003/0004, and the trigger `on_booking_deleted`;
- 3 storage triggers that are platform-managed (expected).

**Ordering risk:** two ledgers coexist. Rebuilding a fresh environment from the repo would lack the drift objects above, and replaying both folders runs 0015 twice (safe). Phase 1B migrations `001`→`002`, and the separately approved `003`, must go through the migration tool only. Nothing was applied, repaired or reverted.

## 6. SMS provider readiness (Saudi Arabia)

**Registration and sender ID:**

- Registration of an alphanumeric sender ID is mandatory: up to 11 Latin characters, no Arabic or digits-only names, transactional only.
- Advertising IDs end in `-AD`.
- **Documents:** delegation/NOC letter on letterhead, proof of contract, a commercial registration valid for at least 2 months, VAT/Zakat certificates.
- **Fees and lead time:** annual fees of about 230–299 SAR per sender name. Account activation takes about 3–7 business days, with sender approval through the regulator's system.
- **Sources:** Unifonic KSA sender rules, Taqnyat packages FAQ, Msegat FAQ/API, the 8x8 / Telnyx / AWS KSA guides, and the CST SMS regulation 515/1445.

**Candidate providers:** local aggregators (Unifonic, Taqnyat, Msegat) or international ones (Twilio and similar). Several international ones register sender IDs only for international brands.

**Required secrets (names only, none created):**

| Secret / setting | Purpose |
|---|---|
| `SMS_PROVIDER` | Selects the provider |
| Provider credentials, e.g. `SMS_API_KEY` / `SMS_USERNAME` | Calling the provider |
| `SMS_SENDER_ID` | The approved sender name |
| `OTP_PEPPER` | At least 32 random characters; keys code hashes, IP digests and phone tags; rotation invalidates live codes and resets buckets |
| Optional `OTP_TRUSTED_PROXY_HOPS`, `OTP_TRUST_CF_CONNECTING_IP`, `OTP_SEND_MIN_MS` | Network and timing settings |

**Message format:**

- The code SMS is `رمز التحقق من تِكلّه: 123456\nTKLH code: 123456`: 46 characters, one UCS-2 part, test-enforced.
- The notice SMS is 2 parts, test-enforced, and contains no code.
- No links (KSA requires URL whitelisting; shorteners are forbidden).

**Delivery and failure handling:**

- "Accepted" means the provider returned a message id; it is not a delivery receipt. Providers charge at submission, not on delivery.
- An 8 s timeout is treated as `unknown`, and the code is retired: the user requests a new one, with the cooldown applying.
- A reject retires the code too. Every failed delivery still counts toward the limits.
- Delivery-receipt callbacks are optional, phase 2.

**Volume and cost assumptions** (illustrative, to be replaced with real numbers):

- 1,000 active customers × 2 sign-ins × 1.2 resends ≈ 2,400 SMS/month, plus partners about 300, so about 2,700/month.
- At Taqnyat's listed 0.063–0.106 SAR/SMS including VAT (100k vs 5k packages), that is about 170–290 SAR/month.
- The candidate daily ceiling of 2,000 SMS caps abuse cost at about 130–210 SAR/day.

## 7. ESLint errors (8; none security-relevant, none changed)

| File:line | Rule | Impact |
|---|---|---|
| `VendorCalendar.tsx:269` | no-explicit-any | Package rows are untyped before the `approval_status` / `archived` filter; a column rename would silently empty the quick-pick. Low. |
| `useMarketPrices.ts:45` | no-explicit-any | Joined row untyped; price buckets could silently skip. Low. |
| `lazyWithRetry.ts:11`, `Index.tsx:24` | no-explicit-any | Generic component props; type-only. None. |
| `ui/command.tsx:24`, `ui/textarea.tsx:5` | no-empty-object-type | shadcn boilerplate. None. |
| `decorStudio.ts:35` | prefer-const | Style. None. |
| `tailwind.config.ts:173` | no-require-imports | Build-time config. None. |

The 45 warnings are 20 `only-export-components`, 14 `exhaustive-deps` (not individually reviewed) and 11 unused disable directives. All the errors are safe to fix in a small typed change, with separate approval.

## 8. Test evidence (this turn)

| Suite | Result |
|---|---|
| Review unit (`vitest --config review/phase1-auth/vitest.config.ts`) | exit 0; 4 files, 47 tests |
| Review integration, isolated PostgreSQL 17.9 | exit 0; 29 passed + 2 BLOCKED markers skipped (2 files) |
| E2E: real auth server 2.180.0 + PostgreSQL 17.9 (`review/phase1b/run-e2e.sh`) | exit 0; 16 passed + 1 marker skipped |
| Typecheck, review and phase1b | exit 0 / exit 0 |
| Deno check of both entrypoints | exit 0 |
| ESLint on `review/` | exit 0 |
| UI candidates (Phase 1 + admin) in a `/tmp` copy | typecheck 0, vitest 43/43, eslint on 9 changed files 0, build 0, admin numbers absent from the bundle |
| App (unchanged) | vitest 43/43, typecheck 0, build 0 (to `/tmp`), eslint exit 1 (8 errors, 45 warnings) |

PostgreSQL 16 was not re-run this turn.

## 9. Deployment prerequisites and rollback

**Prerequisites, in order:**

1. P0 domain fix (owner).
2. The owner reads the live auth settings at **More → Users → Auth settings**: sign-up, auto-confirm, secure email change, email OTP expiry. Then the owner disables public sign-up.
3. Provider contract, sender ID approval, and secrets set (names above).
4. A person validates the token-hash exchange on an isolated draft (section 1.3).
5. Measure the proxy hops on the isolated draft.
6. Apply `001` + `002` (migration tool, byte-for-byte), then deploy the functions and publish the Phase 1 UI patch in one window.
7. Separately approve and apply `003` + the admin UI patch.
8. Run the post-apply checks in `MANIFEST.md`.

**Rollback:**

- Functions: keep the v2 functions with `SMS_PROVIDER` unset (fail closed). **Never** redeploy the old code-echo functions.
- Migrations 001/002 stay; they are additive.
- 003 has its own rollback file.
- Partner password login is unaffected throughout.

## 10. Remaining production blockers

| # | Blocker | Owner / waiting on |
|---|---|---|
| B1 | Register `tekillah.app` + null MX | Business owner |
| B2 | SMS provider + sender ID + secrets | Business owner (contract, documents) |
| B3 | Token-hash exchange validation, or choose native phone auth | A person on an isolated draft (platform blocks the agent) |
| B4 | Live auth settings read + sign-up disabled | Business owner (settings screen) |
| B5 | Proxy hop count measured | Isolated deployment |
| B6 | Deployed function versions unobservable | Platform |
| B7 | Approval for 003 + admin UI | Business owner |
| B8 | Drift reconciliation (`event_days`, `on_booking_deleted`) as forward migrations | Separate approval |
