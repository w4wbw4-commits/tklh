# TKLH — P0 Authentication Domain Security: Remediation Report

Status: **candidate only. Nothing applied, deployed, purchased, sent or changed.**
No production database, auth setting, identity, role, secret, DNS record or
published app was touched. Every file is under `review/` (imported by nothing).

---

## 1. Immediate security assessment (read-only)

| Item | Result | Evidence |
|---|---|---|
| Auth users | 33 | schema-level counts only, no identifiers read out |
| Identities `<digits>@phone.tekillah.app` | **31**, all confirmed, all with a password | same |
| — customer only | 25 | role join counts |
| — partner (vendor role) | 6 | same |
| — admin role | 4 (the 4 listed admins; roles overlap) | same |
| Identities on `phone.tklh.sa` | 0 | same |
| Active sessions / MFA factors | 9 / 0 | same |
| `tekillah.app` | **not registered** (registry: no record; DNS: no answer); available to buy at $9.99 first year, $14.80/yr renewal | registrar search, RDAP, DNS |
| `phone.tklh.sa` | NXDOMAIN (nothing published yet); no wildcard on `tklh.sa` | DNS |
| `tklh.sa` (apex) | real Google Workspace mail (MX) — **must not** host synthetic identities | DNS |
| Admin phone numbers | shipped in the public app bundle (`src/lib/admins.ts`) → their identity emails are derivable | source + built bundle |

**Email-based auth routes that reach a synthetic identity**

1. Public password recovery (`/recover`, used by `src/pages/ForgotPassword.tsx`): anyone can request it for any email. For a synthetic identity the reset link is mailed to `…@phone.tekillah.app` → **whoever registers `tekillah.app` and adds an MX record receives working reset links for every account, including the 4 admins.**
2. Magic link / email OTP (`/otp`) if enabled on the hosted auth server — same recipient, same impact. Hosted setting not readable from here (unverified).
3. Email change confirmation / "email changed" notices go to the current address.

**Can unverified synthetic identities receive reset links?** All 31 live identities are already confirmed, so the question does not change the live risk. The e2e suite contains a test that records the auth server's behaviour for an unconfirmed identity; it has not run (see §5).

**Suspicious activity.** No recovery or OTP tokens are outstanding and no `recovery_sent_at` / `email_change_sent_at` timestamps exist on synthetic identities. The auth log query returned no rows, so there is **no historical assurance** beyond the current table state.

**Separate, already-reported P0 (unchanged here):** the live `phone-otp` function returns the sign-in code in its response unless `PHONE_OTP_DEV_ECHO=false` is set. Whether production sets it is unverified. If it does not, anyone can sign in as any phone number today, independent of the domain issue. Phase 1 (`review/phase1-auth/`) removes this; it waits on an SMS provider.

---

## 2. Recommended architecture

| | **A. Rename to `phone.tklh.sa`** (recommended now) | **B. Native phone auth** (optional later) |
|---|---|---|
| What changes | Each identity email `9665XXXXXXXX@phone.tekillah.app` → `9665XXXXXXXX@phone.tklh.sa` through the auth admin API | Users get a confirmed `phone`; sign-in by phone + SMS/password; email identities removed |
| User IDs / relations | Unchanged by construction (same row, email column only) | Unchanged, but every login screen, both server functions and Phase 1 flows are rewritten |
| Dependency | One DNS change you make at your registrar (null MX on `phone.tklh.sa`) | An SMS provider supported by the auth server, registered KSA sender name, hosted phone-auth settings — **not available today** |
| Lockout risk | Low: passwords and sessions survive the rename (tested in e2e design; unit-tested logic) | Medium: password logins must move to phone, recovery flow changes |
| Removes the recovery hole | Yes, once the null MX is published and the rename is done | Yes |
| Time to protection | Hours (DNS + 3 gated steps) | Weeks (provider onboarding) |

**Recommendation:** Option A now, plus registering `tekillah.app` as containment. Option B stays possible later because A keeps the same user IDs; Phase 1's OTP v2 is already dual-domain and creates new identities only on `phone.tklh.sa`.

Why a subdomain and not `tklh.sa`: the apex receives real mail, so `9665…@tklh.sa` could collide with real mailboxes and reset links would be delivered. A dedicated subdomain with a **null MX** guarantees that no mail can ever be delivered to it.

---

## 3. Emergency containment (in order)

1. **Register `tekillah.app` now** (Settings → Domains, or any registrar). This is the only step that closes the hole immediately for the existing 31 identities, because changing source code does not change the identities already stored. I did **not** buy it.
2. **On `tekillah.app`, publish "accept no mail" records** (no website needed):

   | Name | Type | Value |
   |---|---|---|
   | `tekillah.app` | MX | `0 .` |
   | `phone.tekillah.app` | MX | `0 .` |
   | `tekillah.app` | TXT | `v=spf1 -all` |
   | `phone.tekillah.app` | TXT | `v=spf1 -all` |
   | `_dmarc.tekillah.app` | TXT | `v=DMARC1; p=reject; sp=reject` |

   Do not add an A/AAAA record for `phone.tekillah.app` (with no MX, mail falls back to the A record).
3. **Publish the same on `phone.tklh.sa`** at the `tklh.sa` DNS provider (manual, before migration step 4):

   | Name | Type | Value |
   |---|---|---|
   | `phone.tklh.sa` | MX | `0 .` |
   | `phone.tklh.sa` | TXT | `v=spf1 -all` |
   | `_dmarc.phone.tklh.sa` | TXT | `v=DMARC1; p=reject` |

   Verify: `dig +short MX phone.tklh.sa` → `0 .`. This leaves `tklh.sa` Google mail untouched.
4. **Hosted auth settings to confirm (read-only for me; you or an approved step changes them):** public sign-up disabled (the app never uses it); email magic-link / email OTP disabled; "email changed" notification **off** during the rename (otherwise a notice is sent to the old, uncontrolled address — no token, but still a leak); email rate limit low.
5. Until steps 1–2 are done: avoid publicising admin numbers further; the bundle exposure is removed by the Phase 1 admin patch.

---

## 4. Exact migration procedure (each step is a gate)

| Step | Action | Gate / check |
|---|---|---|
| G0 | Register `tekillah.app` + records of §3.2 (strongly recommended; also makes rollback safe) | `dig MX tekillah.app` → `0 .` |
| G1 | Records of §3.3 on `phone.tklh.sa` | `dig MX phone.tklh.sa` → `0 .` |
| G2 | Confirm hosted auth settings of §3.4 | screenshot / settings read |
| **G3** | Apply `migrations/004_identity_domain_guard.sql` (drops the fixed-email admin auto-grant trigger; keeps all role rows) | `select count(*) from pg_trigger where tgname='trg_auto_grant_primary_admin'` = 0; admin count unchanged (5) |
| G4 | Deploy the dual-domain patch (`live-patch/live-dual-domain.patch`): new identities only on `phone.tklh.sa`; lookups paginated on both domains, conflicts stop; partner login tries official then legacy | existing users still sign in (both portals); one test account created → on `phone.tklh.sa` |
| G5 | Deploy `functions/identity-domain-migrate` (admin-only, dry-run default); run **dry-run** from an admin session | expected: `planned: 31, conflicts: [], unconfirmed: [], nonSynthetic: 2` |
| G6 | **Execute** with body `{"mode":"execute","confirm":"MIGRATE phone.tekillah.app TO phone.tklh.sa"}` | `migrated: 31, failed: []`; `select count(*) from auth.users where email like '%@phone.tekillah.app'` = 0 |
| G7 | Verify: each admin signs in (password unchanged); partner login; customer code sign-in; admin pages load; role count unchanged | manual checklist |
| G8 | Apply `migrations/005_identity_domain_display_data.sql` (rewrites copied synthetic emails in `vendor_applications`) | 0 rows matching legacy pattern |
| G9 | After ~14 days with zero legacy identities: set `legacyFallback: false`, drop the legacy line in `src/lib/admins.ts`, delete the migrate function | — |

Why G3 must precede G6: the live trigger grants admin to whoever holds one of the four listed legacy emails (on insert **or** email change). After the rename those emails are free; with the trigger present, anyone obtaining one becomes admin. The e2e test "GATE G3" demonstrates it.

Order G4 → G6 matters: the current live code finds accounts **only** on the legacy domain (customer function reads only the first 50 users; partner function the first 1000). Renaming before G4 would lock everyone out and create duplicates.

---

## 5. Test results

> **Superseded by `FINAL_REPORT.md` §2:** the e2e suite has since run — 9/9 passed after fixing an unconfirmed-identity defect.

| Suite | Result |
|---|---|
| P0 unit (`tests/unit`, stubs) | **11/11 passed** — helpers; never `@tklh.sa`; strict parsing; paginated lookup; conflict detection; plan (skip done, conflicts untouched, malformed reported); idempotent re-run; concurrent target claim recorded, no duplicate; rollback refusal; handler (401/403/origin, dry-run default, exact phrase, unknown fields, no emails/phones in output, rollback 409); dual sign-in (official first, legacy only on invalid credentials, no fallback on 429, one generic failure) |
| Phase 1 unit (updated to official domain) | 47/47 passed |
| Phase 1 DB integration on isolated PostgreSQL 17 **and** 16 | **32 passed, 2 skipped (BLOCKED markers)** on each; includes 3 new P0 tests: lookup finds legacy and official identities; legacy + official for one phone → no account, sign-in fails closed; challenge issued before a rename still binds the same user ID |
| Flaky test found and fixed | Phase 1B "no phone numbers in buckets" matched `%9665%` against random hex digests (≈1 in 3 runs fails). Now checks the actual numbers used; 4 consecutive passes |
| Dual-domain patch on a **copy** of the project | applies cleanly; app TypeScript 0 errors; Deno check of both live functions OK; app tests **43/43**; production build OK; built bundle contains the official domain |
| Migration function (Deno entrypoint) | `deno check` OK; P0 TypeScript 0 errors; ESLint clean |
| **P0 e2e (real auth server + local mail sink)** — 9 tests | **NOT RUN.** Starting the local mail sink / auth migration harness was refused by the approval policy earlier in this task, and I did not retry or work around it. The suite reports itself BLOCKED. It covers: the recovery-link takeover on a legacy admin (threat proof); unconfirmed-identity recovery behaviour; gate G3; admin-only handler dry-run → execute; IDs, roles, owned booking/payment/invoice rows, passwords, pre-rename session refresh; "rename sends no email"; recovery after migration (legacy → nothing sent, official → addressed to `phone.tklh.sa`); conflicts; rename racing 8 customer code sign-ins + 8 partner logins; partner code reset and admin role after rename; rollback refusal and safe rollback/forward. Run with `bash review/p0-identity-domain/run-e2e.sh` once you approve it (loopback only, throwaway data, nothing leaves the machine) |

What is therefore **not** verified against a real auth server: that renaming keeps passwords/sessions, sends no email, and that the hosted server behaves like 2.180.0. The logic is unit-tested; the server behaviour is not.

---

## 6. Risk assessment

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Someone registers `tekillah.app` before G0 | Real (domain is purchasable, admin numbers public) | Full takeover of any account incl. admins | G0 now |
| Rename before dual-domain code | Only if steps reordered | Everyone locked out; duplicate accounts | G4 before G6; dry-run gate |
| Freed legacy admin emails reused | High if G3 skipped | New admin | G3 (004) before G6 |
| Duplicate identity for one phone | Low (0 today) | Ambiguous login | Conflicts reported, never touched; lookups fail closed |
| "Email changed" notice to legacy address | Depends on hosted setting | Info leak only | G2 |
| Hosted auth differs from local 2.180.0 | Unknown | Rename side effects | Run e2e; dry-run first; G7 checklist |
| Rollback to an uncontrolled domain | Only if forced | Reopens the hole | Rollback refused unless `IDENTITY_LEGACY_DOMAIN_SAFE=null-mx-verified` |
| Code echo in live `phone-otp` | Unverified env | Any-account sign-in | Phase 1 (separate) |

---

## 7. Rollback plan

- **Before G6:** revert G4/G5 deploys and nothing else changes (G3 trigger removal stays — restoring it reintroduces a privilege escalation; Phase 1B 003 has the audited replacement).
- **After G6, code:** do not restore legacy-only code (it cannot find renamed users). Roll forward.
- **After G6, identities:** only if G0 is done and the null MX is verified, set `IDENTITY_LEGACY_DOMAIN_SAFE=null-mx-verified` and call the function with `{"mode":"execute","direction":"rollback","confirm":"ROLLBACK phone.tklh.sa TO phone.tekillah.app"}`. Without that assertion the function refuses (409), so rollback can never restore the vulnerability. IDs never change in either direction.
- **005:** reversible with the inverse `regexp_replace`; display data only.

---

## 8. Remaining external requirements

1. Your decision and purchase of `tekillah.app` (I cannot buy or take payment).
2. DNS records of §3.2/§3.3 at your providers (I make no DNS changes).
3. Read/confirmation of hosted auth settings in §3.4.
4. Approval to run the isolated e2e suite (mail sink + local auth server).
5. Separate approvals for G3 (migration 004), G4/G5 (deploys), G6 (execute), G8 (migration 005).

---

## 9. Files

See `MANIFEST.md`.
