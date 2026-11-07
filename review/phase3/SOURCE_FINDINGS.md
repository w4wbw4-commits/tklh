# Production source security findings

## Method and limitations
Strictly static, read-only review of `src/` production paths, `supabase/functions/` (including shared modules), all 56 ordered SQL migrations, and `supabase/config.toml`. Generated `src/integrations/supabase/types.ts` was not used as security evidence. No builds, database connections, project endpoint requests, or exploitation were performed. Only this requested report was written.

Findings describe source-defined behavior, **not proof of live exposure**. Migration application order/history, deployed function versions, effective grants/default privileges (including PUBLIC/inherited grants), exposed schemas, gateway JWT settings, Auth signup/email-change restrictions, SMS credentials, OTP echo environment, storage global limits and existing bucket settings could not be verified. Monetary fraud scenarios concern database/business records; actual settlement or payment-provider acceptance was not established. Listed privileged identities are intentionally omitted (4 listed identities).

Paths below are repository-relative. Evidence quotes omit identity values. Severity assumes the affected source is deployed with normal Supabase API access; explicit environmental dependencies are called out.

## Summary

| ID | Severity | Finding |
|---|---|---|
| SEC-01 | CRITICAL | OTP responses disclose verification codes by default |
| SEC-02 | CRITICAL | Email-string trigger automatically grants admin/vendor roles |
| SEC-03 | HIGH | Customers can forge payment records and financial state |
| SEC-04 | HIGH | Booking writes allow financial tampering and tenant reassignment |
| SEC-05 | HIGH | Vendors can self-approve on insert and override moderation fields |
| SEC-06 | MEDIUM | Public definer review RPCs bypass visibility and stakeholder policies |
| SEC-07 | MEDIUM | OTP consumption and attempt limits are non-atomic and cross-purpose |
| SEC-08 | MEDIUM | Authenticated AI generation lacks application quotas |
| SEC-09 | MEDIUM | Upload MIME/size controls are not enforced by source-defined backend rules |
| SEC-10 | MEDIUM | Relationship-blind writes permit cross-tenant incident/checklist injection |
| SEC-11 | MEDIUM | Public application inserts accept internal review state and enable spam |
| SEC-12 | LOW | Raw edge errors and account-existence responses leak information |
| SEC-13 | LOW | Function execution revocations omit inherited PUBLIC privileges |

## SEC-01 — OTP responses disclose verification codes by default
**Severity: CRITICAL**

**Evidence**
- `supabase/functions/phone-otp/index.ts:108-110`: `// TODO: send ... over SMS`; `const echo = (Deno.env.get("PHONE_OTP_DEV_ECHO") ?? "true") !== "false"`; response includes `devCode: code`.
- `supabase/functions/partner-auth/index.ts:106-112`: same default-true echo; `...(delivery.delivered || !echo ? {} : { devCode: code })`.
- `supabase/functions/phone-otp/index.ts:183-200`: creates a confirmed account or `updateUserById(user.id, { password, ... })`; the successful flow returns a login credential at lines 218-222.
- `supabase/functions/partner-auth/index.ts:182-194`: verified code authorizes an existing account password replacement.
- `supabase/config.toml:9-10`: `[functions.phone-otp]` / `verify_jwt = false`.

**Scenario / scope:** An unauthenticated caller requests a victim's code, reads it from the response, and verifies it to obtain a login credential or reset the password. Customer and partner accounts share the same synthetic identity scheme, so the phone flow can affect partner accounts as well. Combined with SEC-02 this can compromise privileged accounts. Phone flow echoes unless explicitly disabled; partner echo additionally requires unsuccessful delivery. Live environment values and partner endpoint gateway accessibility were not verified.

**Recommended fix:** At both echo locations remove `devCode` from production responses entirely; use only `return json({ ok: true, delivered: true })` after successful SMS delivery, and return a generic failure otherwise. Implement delivery in phone-otp before enabling the flow. Fail closed if provider configuration is absent. Invalidate outstanding challenges and revoke affected sessions/rotate credentials after assessing past exposure. Do not treat CORS as a mitigation.

## SEC-02 — Email-string trigger automatically grants admin/vendor roles
**Severity: CRITICAL**

**Evidence**
- `supabase/migrations/20260820150337_c51816d9-1449-4990-95ae-9ec7560ab07f.sql:8-16`: `IF NEW.email IN (...) THEN INSERT INTO public.user_roles ... VALUES (NEW.id, 'admin'), (NEW.id, 'vendor')`. The list contains 4 listed identities; there is no verification/provisioning-origin check.
- `supabase/migrations/20260421232500_3fa4c392-08cb-49f2-a415-fe25c73f7ffe.sql:124-127`: trigger runs `AFTER INSERT OR UPDATE OF email ON auth.users`.
- `src/lib/admins.ts:6-21`: the same privileged identity allowlist is shipped to browsers.

**Scenario / scope:** If generic Auth signup or email change permits claiming an available allowlisted synthetic email, the trigger grants privileges on the write, without requiring verified control of the underlying phone. An email confirmation requirement alone does not prevent a trigger granting roles at initial insertion; actual session availability still depends on Auth settings. SEC-01 provides a separate takeover path for existing accounts. Impact spans all admin-protected tables and vendor rights. Generic signup/email-change exploitability depends on live Auth settings and identity occupancy.

**Recommended fix:** Remove the auto-grant trigger and email-based backfill. Provision privileged roles exclusively through a trusted operator/server workflow tied to preverified immutable user UUIDs; require MFA. Remove identity allowlists from `src/lib/admins.ts` and consume database-authoritative role state. Audit current privileged rows and revoke unintended grants. `user_roles` RLS itself permits management only by existing admins; this finding is the privileged trigger path, not unrestricted direct inserts.

## SEC-03 — Customers can forge payment records and financial state
**Severity: HIGH**

**Evidence**
- `supabase/migrations/20260416210216_2c2cc482-0002-4cbf-ab33-8d4c8dd47d40.sql:48-62`: caller-writeable payment fields include `booking_id`, `vendor_id`, `amount`, `platform_fee`, `vendor_net`, `total_charged`, `status`, `released_at`, and `released_by`.
- Same file `:82-84`: payment INSERT checks only `WITH CHECK (auth.uid() = customer_id)`.
- Same file `:95-104,121-125`: payout INSERT checks vendor ownership but does not constrain submitted approval/payment metadata or amount to an available balance.

**Scenario / scope:** A signed-in customer submits a payment row with their own customer ID but an unrelated booking/vendor ID, invented amounts, or released status. A vendor can submit their own payout with forged approval fields or excessive/negative amounts. RLS ownership of the new row does not attest payment receipt or financial correctness. Reporting and any fulfillment logic trusting those rows can be corrupted; external funds transfer was not verified.

**Recommended fix:** Remove customer direct payment INSERT and vendor financial-state writes. Use server-only verified payment callbacks with idempotent provider transaction IDs; derive customer/vendor/amount from the authorized booking. For payout requests expose a narrow RPC accepting only amount/notes and enforce positive amount, locked available balance, and fixed initial state. Add foreign keys, immutable ownership, state constraints, and column privileges; never accept release/approval metadata from clients.

## SEC-04 — Booking writes allow financial tampering and tenant reassignment
**Severity: HIGH**

**Evidence**
- `supabase/migrations/20260416194802_834da58f-a93c-4ed2-862c-45f79f3e7f6f.sql:197-205,221-223`: booking accepts caller-specified `vendor_id`, `package_id`, `total_price`, `status`; INSERT checks only `auth.uid() = customer_id`.
- `supabase/migrations/20260808133045_c1e0f6d0-6dd2-441e-adf2-8ef7f63ee966.sql:1-13`: UPDATE `USING` and `WITH CHECK` both allow **customer OR owning vendor** without freezing ownership or financial fields.
- `supabase/functions/generate-invoice/index.ts:64-71`: invoice uses stored `total_price` and `paid_amount` as authoritative amounts.

**Scenario / scope:** A customer changes price/payment/status or moves their booking to a different vendor while retaining their customer ID. A vendor can replace the customer ID while retaining their vendor ID, potentially exposing notes or event-linked data to another customer. The OR-based check passes before and after the update; explicit WITH CHECK does not solve field-level authorization. Generated invoices and availability/status triggers can consume tampered records.

**Recommended fix:** Revoke broad booking INSERT/UPDATE and replace with narrow authorized RPCs. Compute prices from approved catalog data, enforce package/vendor and event/customer relationships, fix initial status, and permit role-specific state transitions. Make customer/vendor/event ownership immutable except through an admin-only transfer workflow; allow payment fields only from trusted settlement logic. Keep explicit RLS checks in addition to these field controls.

## SEC-05 — Vendors can self-approve on insert and override moderation fields
**Severity: HIGH**

**Evidence**
- `supabase/migrations/20260416194802_834da58f-a93c-4ed2-862c-45f79f3e7f6f.sql:108-111`: INSERT requires only `auth.uid() = user_id`; owner UPDATE is broad.
- `supabase/migrations/20260429014041_86d59f42-9e20-481e-ab5c-bfc71e760651.sql:25-30,37-40`: approval-field guard copies OLD values only `BEFORE UPDATE`; it does not protect INSERT or `hidden`/`hidden_until`.
- `supabase/migrations/20260417151630_4e2244fb-ac28-4d70-b3a0-f84e587cc387.sql:9-12`: approval/review fields are ordinary vendor columns.
- `supabase/migrations/20260423234949_a68fafa6-01cc-4b6a-93ad-b139ab253bd7.sql:3-4`: moderation visibility fields `hidden`, `hidden_until`.

**Scenario / scope:** Any authenticated account able to insert its own vendor row supplies `verified=true` and `approval_status='approved'`, bypassing administrative onboarding (subject to normal required fields/pricing constraints). An existing owner can clear `hidden` to undo moderation. Delete/reinsert can bypass UPDATE-only protections. Catalog trust and vendor moderation are affected; this does not itself grant the admin role.

**Recommended fix:** Enforce protected defaults on BEFORE INSERT and immutable admin-managed fields on UPDATE, including visibility flags. Require trusted approval, not caller-provided approval columns. Restrict INSERT/UPDATE column privileges or provide narrow RPCs. Apply the same pattern to package approval fields: owner-managed package writes at initial migration lines 162-165 and the resubmit trigger at `20260417151630...sql:78-94` do not constitute an approval authorization check.

## SEC-06 — Public definer review RPCs bypass visibility and stakeholder policies
**Severity: MEDIUM**

**Evidence**
- `supabase/migrations/20260801160630_0a80a6be-6c99-45f4-83d0-be32606fc358.sql:5-23`: base reviews/replies are stakeholder-only and anonymous SELECT is revoked.
- Same file `:25-41`: `SECURITY DEFINER` review RPC returns comment and `reviewer_name`, filtering solely `WHERE r.vendor_id = _vendor_id`.
- Same file `:44-59`: definer reply RPC similarly filters solely on vendor ID; both explicitly grant EXECUTE `TO anon, authenticated`.

**Scenario / scope:** An anonymous caller supplies a vendor ID to retrieve reviews/replies even for hidden, rejected, or inactive vendors, bypassing base-table stakeholder policies. Reviewer display names are also exposed. Public approved-vendor reviews may be intentional; the concrete gap is absence of any publication/visibility condition in the privileged API.

**Recommended fix:** For public RPCs join vendors and enforce approved/active/not-hidden visibility and a documented public-field projection (prefer pseudonyms). For nonpublic records require owner/customer/admin authorization. Otherwise revoke public/anon execution. Preserve the pinned search path already present.

## SEC-07 — OTP consumption and attempt limits are non-atomic and cross-purpose
**Severity: MEDIUM**

**Evidence**
- `supabase/functions/phone-otp/index.ts:119-151`: reads challenge/attempts, then separately writes `attempts: (challenge.attempts ?? 0) + 1` or `consumed_at` by ID only.
- `supabase/functions/partner-auth/index.ts:123-153,177,193`: same read/modify/write pattern; consumes only after account mutation.
- `supabase/functions/partner-auth/index.ts:85,99-103`: `purpose` controls account-existence behavior but is not persisted in the challenge; both endpoints select by phone, not purpose/flow.
- `supabase/functions/phone-otp/index.ts:89-105` and `partner-auth/index.ts:90-103`: send count and insert are separate operations, scoped only to the target phone.

**Scenario / scope:** Parallel requests can all observe a valid unused challenge or the same attempt count, exceeding intended verification/send limits and reusing a code for competing account mutations. A code issued by one endpoint/purpose can be submitted to the other. Attackers can also exhaust a target's send quota without proving ownership. This remains relevant after removing code echo.

**Recommended fix:** Use a transactional server-only challenge RPC with row locking/atomic increments and conditional consume returning exactly one row; verify unconsumed, expiry, purpose, action and attempt budget in the transaction. Reserve the challenge before account mutation and handle retries explicitly. Make send quotas atomic; add trusted IP/device and global quotas, cooldowns and bot controls. Check storage-operation errors rather than assuming consumption succeeded.

## SEC-08 — Authenticated AI generation lacks application quotas
**Severity: MEDIUM**

**Evidence**
- `supabase/functions/generate-invitation/index.ts:14-31,58-69`: validates caller/event ownership then directly spends gateway credits; no per-user/event budget or limiter.
- `supabase/functions/match-night/index.ts:17`: separate matching limiter key derives from `req.headers.get("x-forwarded-for")`; source does not establish trusted proxy normalization. Lines 19-22 cap text/image but serialize unbounded `event`, `men`, `women`, `chips` into the prompt.

**Scenario / scope:** An authenticated user repeatedly regenerates invitations for an owned event to consume shared AI budget. Matching limiter evasion depends on whether the gateway overwrites spoofable forwarding headers; this was not verified. Oversized matching metadata can increase prompt cost despite the text/image caps. Gateway 429 handling is not an application quota.

**Recommended fix:** Add atomic per-account/event/time and global spending quotas before invoking AI, with concurrency caps and body-byte limits before JSON parsing. Validate all matching fields with a bounded schema; use gateway-attested identity/IP information rather than trusting arbitrary forwarded headers. Invoice generation also merits a CPU/concurrency limit.

## SEC-09 — Upload MIME/size controls lack source-defined backend enforcement
**Severity: MEDIUM**

**Evidence**
- `supabase/migrations/20260416194802_834da58f-a93c-4ed2-862c-45f79f3e7f6f.sql:349-360,375-380`: bucket creation lacks `file_size_limit`/`allowed_mime_types`; upload policy checks only bucket and caller folder.
- `supabase/migrations/20260417151630_4e2244fb-ac28-4d70-b3a0-f84e587cc387.sql:151-170`: same for IBAN documents.
- `src/domain/partner/service.ts:82-97`: filename-derived extension and direct document/portfolio upload without shared MIME/size validation.
- `src/components/tekillah/vendor/VendorProfileForm.tsx:164-167,191-194`: document checks are browser-side size checks. Some media components check `file.type`, also client-controlled.

**Scenario / scope:** A signed-in user bypasses browser checks and uploads arbitrary content or large files into their folder, consuming storage and exposing staff to malicious documents. Public portfolio uploads can host arbitrary content absent live limits. No source migration configures bucket MIME/size limits; platform-level limits may still exist.

**Recommended fix:** Configure bucket-specific MIME allowlists and byte caps in migrations, validate actual signatures in a trusted upload processor, quarantine/scan documents, randomize safe server-derived extensions, strip active image content, and enforce per-user quotas. Browser validation is useful UX but not enforcement. Keep identity documents private and use short-lived signed URLs.

## SEC-10 — Relationship-blind writes permit cross-tenant incident/checklist injection
**Severity: MEDIUM**

**Evidence**
- `supabase/migrations/20260421232500_3fa4c392-08cb-49f2-a415-fe25c73f7ffe.sql:7-18,29-38`: report stores independent customer/vendor/booking IDs; INSERT checks only customer ID; vendor ID determines vendor access.
- `supabase/migrations/20260429152838_267106a4-4253-493a-97a4-569ceddaaac0.sql:97-100,111-118`: checklist vendor-management policy checks owned `vendor_id`, while customer read is determined by `booking_id`; no binding of that booking to that vendor.

**Scenario / scope:** A customer fabricates an incident against an unrelated booking/vendor. A vendor inserts a checklist using their own vendor ID but another tenant's known booking ID, placing attacker-controlled instructions in that customer's workflow. UUID secrecy is not relationship authorization. These are integrity/tenant-injection findings, not proof of unrestricted booking reads.

**Recommended fix:** Require an authorized booking and derive its customer/vendor server-side on every write. Add foreign keys and composite relationship constraints or immutable derived IDs. Prevent customers from populating internal incident fields such as `admin_notes`, `resolved_by`, and `resolved_at`. Retain stakeholder RLS after relationship enforcement.

## SEC-11 — Public application inserts accept internal review state and enable spam
**Severity: MEDIUM**

**Evidence**
- `supabase/migrations/20260805153915_4b5768f7-2211-4b00-bdb4-8e19706b04b1.sql:14-18,23-32`: `status`, `review_notes`, `reviewed_by`, `reviewed_at` coexist with public table INSERT and `WITH CHECK (true)`.
- Same file `:47-65`: each insertion generates admin notifications via a definer trigger; no source rate-limiting trigger for this table.

**Scenario / scope:** Anonymous callers submit applications already marked approved or with spoofed review metadata, and flood applications plus admin notifications with unbounded text. This is not proof that a vendor role is granted automatically; the demonstrated impact is review-record integrity and notification/storage abuse. Anonymous submission is intentional, unrestricted internal fields are not necessary for it.

**Recommended fix:** Replace public whole-row INSERT with an edge handler/narrow RPC that validates bounded fields, verifies phone control, forces `status='new'` and null internal review metadata, and applies atomic quotas/bot controls. Alternatively grant INSERT only on explicitly public columns and add invariant checks. Keep admin-only read/update/delete policies.

## SEC-12 — Raw errors and account-existence responses leak information
**Severity: LOW**

**Evidence**
- `supabase/functions/generate-invitation/index.ts:88-91` and `generate-invoice/index.ts:213-216`: response uses `err.message` directly as a 500 error.
- `supabase/functions/partner-auth/index.ts:85-88`: `phone_exists` (409) versus `no_account` (404), before send rate limiting.
- `supabase/functions/_shared/sms.ts:32-34`: logs recipient identity when no provider is configured.

**Scenario / scope:** Callers enumerate registered phone identities or learn internal database/provider/configuration errors. Logs unnecessarily retain recipient identifiers. Exact leaked error content and log access/retention were not inspected.

**Recommended fix:** Return generic, stable client error codes with correlation IDs; keep sanitized details in access-controlled logs. Return uniform responses for registration/reset requests and rate-limit before account lookup. Remove/redact recipient identifiers in SMS logs.

## SEC-13 — Function revocations omit inherited PUBLIC privileges
**Severity: LOW**

**Evidence**
- `supabase/migrations/20260820150337_c51816d9-1449-4990-95ae-9ec7560ab07f.sql:22`: `REVOKE ALL ON FUNCTION public.auto_grant_primary_admin() FROM anon, authenticated`.
- `supabase/migrations/20260819211900_46428913-6709-45f7-961b-8d6c2cb66b2a.sql:2` and `20260820150254_332e9b2b-fda5-4f97-9de3-42e3fe692a25.sql:37`: same omission for rate/notification trigger functions.
- `supabase/migrations/20260416194802_834da58f-a93c-4ed2-862c-45f79f3e7f6f.sql:62-73`: definer `has_role` accepts arbitrary user IDs; no source restriction to self/admin or explicit PUBLIC revoke.

**Scenario / scope:** PostgreSQL normally grants function EXECUTE to PUBLIC; revoking named roles does not remove inherited access. These particular revoked functions return trigger, so ordinary direct RPC invocation cannot run them as triggers; **no direct admin escalation from this ACL issue is claimed**. `has_role` can serve as a role-membership oracle for known IDs under default privileges. Live default privileges were not verified.

**Recommended fix:** Revoke EXECUTE from `PUBLIC, anon, authenticated` on internal functions, grant only required callers, and set secure default privileges for future functions. Expose a self-only role function where possible. All reviewed SECURITY DEFINER definitions pin `search_path`; no missing-search-path finding was established. Pin to trusted schemas and disallow untrusted CREATE there.

## Cross-cutting conclusions / non-findings
- **Do not revive superseded findings:** public profile `USING(true)` is removed by `20260429014041...sql:3-7`; unrestricted availability reads are replaced in June/July; review table reads are restricted in August. No remaining sensitive base-table SELECT `USING(true)` was confirmed as a blanket customer-data leak. Public settings/package/media reads require interpretation alongside final column grants and visibility predicates.
- **Missing WITH CHECK is not automatically an RLS bypass:** PostgreSQL generally reuses USING for UPDATE/ALL when WITH CHECK is omitted. `20260808133045...sql` adds explicit checks to multiple tables. SEC-04 concerns permitted ownership alternatives and fields, not the mere omission of that clause.
- **Direct role management:** initial migration `:75-81` restricts `user_roles` management to admins. `src/domain/users/service.ts:20-24,33-45` attempts role self-heal but rechecks server role state; `ensureRole` is not independently an escalation. Browser allowlists/redirects are not a server security boundary.
- **Sensitive storage is private in source:** vendor-documents is created `public=false` at initial migration `:351-352`; iban-documents likewise at `20260417151630...sql:151-154`. No migration making these buckets public was found. `ON CONFLICT DO NOTHING` does not repair an already-public deployed bucket. Verify effective bucket metadata and old objects operationally. Portfolio/public catalog media is a separate intentional public-content surface; public URL reachability is not governed like private signed downloads.
- **Edge auth/config:** config explicitly disables JWT verification for invitation/invoice/phone OTP. Invitation and invoice compensate with shared `getCaller` (`_shared/auth.ts:36-47`) and explicit ownership/admin checks. No standalone IDOR was established in those two handlers. Partner-auth and match-night have no explicit config entry; deployed gateway behavior cannot be inferred from omission. Match-night has no in-handler user authentication and appears designed for public, rate-limited use.
- **CORS:** edge handlers use `Access-Control-Allow-Origin: *`. This permits arbitrary web origins to call/read public OTP endpoints and amplifies SEC-01, but is not by itself an authenticated data bypass because browsers do not automatically supply bearer tokens. Narrow production origins as defense in depth, not as authentication.
- **SSRF/secrets:** observed outbound AI URLs are fixed; SMS endpoint comes from server environment, not caller input. No confirmed server fetch of a request-supplied URL or browser service-role/API secret was established. Secret values were neither inspected nor reproduced. Configured SMS endpoint/redirect behavior and deployed secret exposure remain unverified.
- **Source coverage is not runtime assurance:** browser filters alone are not authorization. Reviewed ownership-backed reads should remain backed by RLS; SEC-03/04/10 document concrete relationship/field gaps rather than labeling every caller-supplied UUID an IDOR. Storage/API grants, disabled-RLS drift, inherited privileges, deployed versions, Auth settings, and audit logs require a separate authorized operational review.
