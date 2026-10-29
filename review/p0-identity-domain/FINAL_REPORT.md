# TKLH — P0 Final Report: Isolated E2E Results, OTP Exposure, Production Sequence

Date: 2026-10-29. Scope: isolated testing and read-only inspection only.
Nothing was deployed, published, migrated or applied. No production account,
role, setting, secret, DNS record or file changed. No SMS or real email sent.
Supersedes §5 (test results) of `REPORT.md`; the rest of `REPORT.md` stands.

---

## 1. Pre-run inspection of `run-e2e.sh` (all conditions verified)

| Condition | Evidence |
|---|---|
| Only local, disposable services | PostgreSQL started by `start-local-postgres.sh` with `listen_addresses=127.0.0.1`, data under `/tmp/review-pg17`, wiped on start. Auth server binds `GOTRUE_API_HOST=127.0.0.1`; its database is dropped and recreated each start. |
| No production DB / auth / credentials / URLs / secrets | Both scripts `unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSL* PGOPTIONS` (the managed connection). JWT secret is 48 random chars per run. The test refuses any URL not on `127.0.0.1`/`localhost` or containing `supabase`/`lovable`/`pooler`, and refuses a database that has platform migration ledgers. No project secret or env file is read. |
| No real SMS | Auth server phone provider off (`GOTRUE_EXTERNAL_PHONE_ENABLED=false`); the OTP flows use an in-memory fake that only records the code. |
| No real email | Auth server SMTP = `127.0.0.1:2526`, the local sink `smtp-sink.py`, which only writes `.eml` files to `/tmp/review-p0-mail` and has no outbound connection code. Sender `noreply@example.invalid`. No hooks, captcha or leaked-password checks configured. |
| Nothing in production changed | Only `/tmp` and loopback ports 54330/9996/2526 are used. Package downloads (PostgreSQL, auth server binaries from the public Nix cache) are the only network traffic. |

After the run: the mailbox held exactly 3 messages, all on loopback — 2 deliberately triggered recoveries to `…@phone.tekillah.app` (threat proofs) and 1 to `…@phone.tklh.sa` (post-migration proof).

---

## 2. E2E results — real auth server 2.180.0 + PostgreSQL 17 + local mailbox

**Final: 9/9 passed, stable on two consecutive runs** (+1 "BLOCKED" marker that only runs when the environment is missing).

| # | Scenario | Result | What was proven |
|---|---|---|---|
| 1 | Threat (before migration) | ✅ | A public recovery request for a legacy **admin** identity mails a working reset link to the legacy domain; following it sets a new password and signs in as admin. This is the live risk. |
| 2 | Unconfirmed synthetic identity | ✅ (recorded) | The auth server **does** mail recovery links to unconfirmed identities (`mailed: true`). Live has 0 unconfirmed synthetic identities. |
| 3 | Gate G3 (auto-admin trigger) | ✅ | With the live auto-grant trigger, a freed legacy admin email re-created by anyone becomes **admin + vendor**. After `004`, it gets only `customer`; the real admin keeps admin. |
| 4 | Migration via admin-only function | ✅ | Non-admin → 403. Dry-run changes nothing. Execute: 0 failures. **User IDs unchanged**; roles unchanged (admin/customer/vendor); owned booking/payment/invoice rows unchanged; email stays confirmed; the identity record's email also updated; **passwords still work** on the new address, legacy address rejected; a **session from before the rename refreshes** and its new token carries the new email; **no email sent** by the rename; re-run is a no-op; `005` rewrites only exact synthetic shapes. |
| 5 | Recovery after migration | ✅ | Recovery for a legacy address → generic 200 and **nothing sent**; for the official address → addressed to `phone.tklh.sa` (null MX in production = undeliverable). |
| 6 | Conflict | ✅ | Legacy + official identity for one phone: reported, neither touched; lookups (function and database) fail closed. |
| 7 | Concurrency | ✅ | Rename racing 8 customer code sign-ins and 8 partner password logins: all succeed, exactly one identity per phone, same user IDs. |
| 8 | Customer / partner / admin after rename | ✅ | Customer code sign-in binds the same user ID; partner code reset sets a password that works; admin keeps the admin role; partner dual-domain login returns the same user. |
| 9 | Rollback | ✅ | Refused without the legacy-domain safety assertion; with it, emails return and logins work; forward again leaves 0 confirmed legacy identities. |

**Defect found by the e2e and fixed in the candidate:** the first run showed the migration would rename (and, because the rename uses `email_confirm=true`, silently **confirm**) unconfirmed legacy identities. A confirmed identity is trusted by the OTP flows, so that could have adopted a squatted account. The planner now reports unconfirmed identities separately and never renames or confirms them (new unit test + e2e assertion). Also fixed: the test harness lacked the `vendor_applications` table (test-only).

**Other suites (re-run after the fix):** P0 unit 12/12; P0 TypeScript, ESLint, Deno check clean; dual-domain patch regenerated and re-applied to a project copy → app TypeScript 0 errors, app tests 43/43, both live functions pass Deno check. Phase 1 suites unchanged from the previous report (47 unit; 32 DB integration on PostgreSQL 17 and 16).

Not covered: the hosted auth server version/settings may differ from 2.180.0 — gate G7 checks this in production.

---

## 3. OTP exposure assessment — **CONFIRMED P0 (high confidence)**

Read-only evidence (no code was requested, no function was called):

| Evidence | Finding |
|---|---|
| Function source (`phone-otp` line 109, `partner-auth` line 107) | Code is returned in the response unless `PHONE_OTP_DEV_ECHO` is exactly `false`; default is **on**. `partner-auth` returns it whenever SMS delivery fails. |
| Project secrets (names only) | Only `LOVABLE_API_KEY` exists. **`PHONE_OTP_DEV_ECHO` is not set** (→ echo on) and **no `SMS_PROVIDER*` secrets** exist (→ no SMS can be delivered, so `partner-auth` always echoes). |
| Live code challenges (counts only) | 67 issued, **53 successfully consumed** (31 Jul – 14 Oct 2026, 7 in the last 30 days). With no SMS provider, successful verification is only possible with a code taken from the response. |
| Live website bundle (`https://tklh.sa`, public files) | Contains the code display: "Demo code: {{code}}" toast on the customer sign-in, and code display on partner register / forgot-password pages. |
| Function logs | None available (no historical evidence either way). |
| Deployed function version | Cannot be read directly; inferred to match the repo from the evidence above. |

**Impact.** Anyone can, for any phone number: request a code (returned to them) → verify → the live `phone-otp` **sets a new random password and returns it** → sign in. This covers customers, partners and the **5 admins** (accounts are found by phone; all 33 users are within the 50 the function reads). It also overwrites the real owner's password. `partner-auth` reset gives the same takeover for partner accounts. No precondition, no domain purchase needed — this is more severe and more immediate than the domain issue.

### Immediate containment procedure (needs your authorization; not executed)

Turning the echo off without preparation would **silently lock out** customers and admins, because no SMS provider exists and admins sign in only by code on `admin.tklh.sa`. So, in order:

1. **Prepare admin access first (≤ 1 hour).** Prepare a password sign-in for `admin.tklh.sa` (candidate code change, not written yet) and have each admin set a known password on their own phone through partner "forgot password", while the echo still works. Verify each admin can sign in with the password.
2. **Prepare a visible customer notice.** A small candidate change: when the server returns no code, show "Sign-in by code is temporarily paused — contact us on WhatsApp" instead of waiting for a code that never arrives. Partners keep password login.
3. **Set the secret `PHONE_OTP_DEV_ECHO=false`** (one secret; no code deploy needed; takes effect on the next function cold start). Verify with **your own** number: the response contains no `devCode`.
4. **Revoke sessions possibly obtained via the exposure** (optional, decided by you): review recent sign-ins of admin/partner accounts; force sign-out of the 5 admins and reset their passwords.
5. **Permanent fix:** Phase 1 (`review/phase1-auth/`) — SMS provider + hashed, rate-limited OTP v2, no echo, no password overwrite.

Trade-off you must accept for step 3: customer sign-in and partner sign-up/reset are unavailable until an SMS provider is connected. If that is unacceptable, the only safe alternative is to keep the service closed to new sign-ins anyway; there is no safe way to keep showing codes.

---

## 4. Exact DNS instructions (you add these; I change no DNS)

**`tekillah.app`** — after registering it (Settings → Domains or any registrar; $9.99 first year, $14.80/yr renewal):

| Host | Type | Value |
|---|---|---|
| `@` (tekillah.app) | MX | priority `0`, target `.` |
| `phone` (phone.tekillah.app) | MX | priority `0`, target `.` |
| `@` | TXT | `v=spf1 -all` |
| `phone` | TXT | `v=spf1 -all` |
| `_dmarc` | TXT | `v=DMARC1; p=reject; sp=reject` |

No A/AAAA/CNAME for `phone.tekillah.app` (a host with an address but no MX would accept mail).

**`phone.tklh.sa`** — at the current `tklh.sa` DNS provider. **Add only these; do not edit or remove any existing `tklh.sa` record** (the Google Workspace MX, SPF, DKIM, DMARC at the apex stay untouched):

| Host | Type | Value |
|---|---|---|
| `phone` | MX | priority `0`, target `.` |
| `phone` | TXT | `v=spf1 -all` |
| `_dmarc.phone` | TXT | `v=DMARC1; p=reject` |

Verification (any machine):
```
dig +short MX tekillah.app          # 0 .
dig +short MX phone.tekillah.app    # 0 .
dig +short MX phone.tklh.sa         # 0 .
dig +short A  phone.tklh.sa         # (empty)
dig +short MX tklh.sa               # unchanged Google records
```

---

## 5. Production migration checklist (do not execute without separate authorization)

| # | Step | Owner | Pass criteria | Stop if |
|---|---|---|---|---|
| 0 | **OTP containment** (§3) | you + approved change | no `devCode` in your own test response; admins sign in by password | any admin cannot sign in |
| 1 | Legacy domain ownership + DNS | you | registrar shows TKLH as owner; `dig` results of §4 | registration fails → proceed anyway, rollback becomes forward-only |
| 2 | New subdomain DNS | you | `dig +short MX phone.tklh.sa` = `0 .`; apex Google MX unchanged | apex records changed |
| 3 | Backups + restore check | you / Lovable | data export (More → Database → Manage → Settings → Export data) saved; a read-only snapshot of `auth.users` id ↔ email (31 rows) kept privately; restore of the export tested on a draft/isolated copy | export or restore check fails |
| 4 | Disable insecure auto-admin grant | migration `004` | trigger count 0; admin role count unchanged (5) | admin count changes |
| 5 | Deploy dual-domain compatibility | deploy of `live-dual-domain.patch` | each portal: an existing account signs in; a new test account is created on `phone.tklh.sa` | any existing sign-in fails → revert deploy |
| 6 | Controlled migration | deploy `identity-domain-migrate`, admin dry-run, then execute | dry-run: `planned 31, conflicts [], unconfirmed [], failed []`; execute: `migrated 31, failed []` | any conflict/unconfirmed/failed in dry-run → stop and review |
| 7 | Verify identity, sessions, permissions | you | 0 legacy identities; same 33 user IDs; role counts unchanged; admin/partner/customer sign-in; an existing session refreshes; owned rows per user unchanged; no email sent (auth email log) | any mismatch → §6 |
| 8 | Remove legacy dependencies (after ~14 days) | candidate change | partner login fallback off; legacy line in `admins.ts` removed; migrate function deleted; `005` applied | legacy sign-ins still observed |
| 9 | Final security audit | me (read-only) + you | re-run of P0/Phase 1 checks against production state; hosted auth settings (sign-up off, email OTP/magic link off, "email changed" notice off) confirmed | any open P0 |

---

## 6. Rollback and recovery

| Point of failure | Action |
|---|---|
| Step 0 | Set `PHONE_OTP_DEV_ECHO` back only as a last resort — it reopens the takeover. Preferred: fix admin password sign-in and retry. |
| Step 4 | `004` is not reverted (reverting restores the escalation). Admin rows are untouched by it, so nothing to recover. |
| Step 5 | Revert the deploy. No data changed. |
| Step 6 partial (`failed` non-empty) | Accounts already renamed keep working (dual-domain lookup). Fix the cause, re-run (idempotent). |
| After step 6, need to go back | Only if step 1 succeeded and §4 verified: set `IDENTITY_LEGACY_DOMAIN_SAFE=null-mx-verified`, run with `direction: "rollback"` and the rollback phrase. Otherwise forward-fix only (the function refuses). User IDs never change either way. |
| Data damage (unexpected) | Restore from the step-3 export; the `auth.users` id ↔ email snapshot restores identity emails through the same admin-only function. |

---

## 7. Remaining security risks

| Risk | Severity | Status |
|---|---|---|
| Live code echo → takeover of any account incl. admins | **P0** | Confirmed (high confidence); containment ready to authorize (§3) |
| `tekillah.app` unregistered; admin numbers public | **P0** | Waiting on purchase + DNS |
| Auto-admin trigger on fixed emails | P1 now, P0 during migration | `004` ready |
| Live lookup reads only first 50 / 1000 users | P2 now (33 users) | fixed in dual-domain patch |
| Hosted auth settings unverified (sign-up, email OTP, notices) | P1 | needs your confirmation |
| No function/auth logs → no forensic history | P1 | add monitoring in Phase 1 |
| Earlier findings (finance sync, booking conflicts, etc.) | various | outside this P0 |

---

## 8. Readiness verdict

- **Isolated validation of Option A: PASSED.** 9/9 e2e scenarios on a real auth server; one defect found and fixed.
- **Production migration: NOT READY / NO-GO yet.** Blocked by: (1) the confirmed OTP code exposure (§3) — contain it first; (2) `tekillah.app` purchase and DNS; (3) `phone.tklh.sa` DNS; (4) backup/restore check; (5) hosted auth settings confirmation; (6) separate approvals for `004`, the deploys, the execute step and `005`.
- Once those are done, steps 4–7 are expected to take under an hour with no user-visible downtime.
