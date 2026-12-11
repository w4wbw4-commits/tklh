## Hardening roadmap — phases 2–7 (isolated only; nothing deployed)
- [x] Phase 2 cross-portal lifecycle (018) — review/phase2/REPORT.md
- [x] Phase 3 security source review + isolated hardening (019) + containment proposal — review/phase3/REPORT.md
- [x] Phase 4 audit trail (020) + backup/restore runbook + synthetic restore drill — review/phase4/REPORT.md
- [x] Phase 5 isolated E2E + regression with 018–021 + launch verdicts — review/phase5/REPORT.md
- [x] Phase 6 synthetic load, RLS read speed-up candidate (021), architecture comparison — review/phase6/REPORT.md
- [x] Phase 7 OTP/SMS isolated review + mock provider adapter — review/phase7/REPORT.md
- [x] Master report — review/ROADMAP_PHASES_2_TO_7_FINAL.md
- [ ] BLOCKED (owner approval): production backup check, containment C1–C6, applying 001–021, publishing
- [ ] BLOCKED (owner/provider): SMS provider, OTP_PEPPER secret, tekillah.app registration, phone.tklh.sa null MX
- [ ] BLOCKED (owner decision): refund accounting (F6a), audit retention period, catalog-to-vendor mappings

## Remaining non-OTP backlog (isolated only) — review/REMAINING_WORK_NON_OTP_COMPLETION_REPORT.md
- [x] Refund ledger (022), legacy invoice review (023), outbox + auto-release dry run (024), paging/reassignment/admin-grant fix (025), AI quota (026), upload guard (027), worker contact lookup (028) + rollbacks
- [x] Customer hourly time + booking request on vendor page; admin finance/reassign/paging UI; mock e-mail worker + bilingual templates; upload check helper
- [x] Tests: DB 170/170, storage/quota 37/37, worker 12/12, unit 43/43, browser 49/49, regression P1 303 · P2 68 · P3 49/5/29 · P4 38 · P6 22
- [ ] Wire paging into invoices/vendors/calendar screens and upload check into forms — candidate follow-up
- [ ] Wizard-to-booking path and partner reschedule — wait on owner product decision
- [ ] Wire AI quota into live functions, bucket size/MIME limits, real e-mail/payment providers, scheduler — wait on owner approval/providers

# Task roadmap

## Replica phase R9 — what R8 left different from the latest planner model
- [x] Step 2: the model's service lists, labels and icons per occasion, «خدمة أخرى», notes, real count.
- [x] Result: only picked services; extra requests box; decor pieces with code; budget in the header and as a chip; per-guest line; «خلّها ضمن ميزانيتي»; venue capacity from the record; side card below the step bar.
- [x] «أفضل المزودين» removed in the four places; studio and call windows in English.
- [ ] Waits on Omar: photos for قاعة أمسية and 11 cars (list sent in the R9 report).

## Replica phase R6 — audit fixes, admin in the portal look, package window motion
- [x] Copy fixes (footer, /about, 404, /invitations, tab titles « · تِكله»); legal wording untouched.
- [x] English leftovers: /package/:id, /studio options panel, /vendor, /invitations sample date.
- [x] /package/:id: site header and the chair-mark placeholder when a venue has no photos.
- [x] Package window grows from the pressed card and shrinks back; off under reduced motion.
- [x] /admin in the partner portal look, all 15 tabs, light and dark, phone bars.
- [x] Widths 768, 1024, 1920 checked on home, store, package window, planner steps, «لوحة زواجك», partner overview, admin.
- [ ] Waits on Omar: homepage numbers; `StepComingSoon` sentence with «—» and «وضمان»; receipt texts «خلال 24 ساعة» and «ليلتك» on /package/:id; admin tab label key `categories.beauty`.
- [x] Visitor idea uploads moved to the server check (Omar approved); scan clean. Live site needs a publish to pick up the new upload path.


## Replica phase R3 — dark mode, as the v16 reference
- [x] Switch in every header, device default, saved as `tklh-theme`, applied before first paint from `public/boot.js`.
- [x] Exact dark colours and the shadcn mapping; customer pages, store, package window, confirm steps, dashboard, sign-in, legal, partner portal, admin.
- [x] Dark pictures at 1440 and 390 with reference comparisons; contrast measured; light mode compared before and after.
- [x] Owner decisions: R3 approved; dark muted text is 66%; /survey keeps its own look without the switch. The /studio 2D drawing remains as approved in R3.

## Replica phase R1 — customer homepage, exact copy of the approved final model
- [x] Header pill and compact icon version; hero with rotating word, three-step pill, counts (+10 approved by Omar) and the oval mirror.
- [x] «ليش تكله؟», «خدماتنا» tiles, «مميزات حلوة», «رسالتنا للمجتمع», wine footer; packages heading, tabs, basis line and one-card phone carousel.
- [x] Side-by-side screenshots at 1440 and 390, English mode, no sideways scroll at 360 to 1920.
- [x] Dark mode: done in R3 for the whole site, partner portal and admin included (Omar's R3 prompt).
- [x] «عشان نكون الحل الأول»: kept word for word (Omar confirmed).

## Phase 8 visual pass — batches 1–2 (customer pages)
- [x] Batch 1: `/weddings`, `/events`, `/conferences`, `/packages`, `/about` in the homepage rhythm; `/packages` and `/weddings` reuse the homepage package cards and window.
- [x] Batch 1: removed the first/best/escrow claims from the three occasion pages in Arabic and English (Omar approved); verified the live pages in both languages.
- [ ] Batch 2: `/v/:vendorId` — price-file items and TKLH sale prices only; otherwise WhatsApp availability enquiry without personal data. Blocked by rule 2 number approval in the public-price review; no verified provider-to-price-file links exist in the current app, so none will be inferred from similar names. No database change.

## Phase 8 visual pass — batch 6, partner portal (first, by Omar's priority)
- [x] Shared shell (sidebar, top bar, phone tab bar, page header, cards, status chips, tables, forms, empty and loading states).
- [x] Screens 1–2: overview `/partner`, bookings `/partner/bookings` (requests tab).
- [x] Screens 2b–7: bookings calendar tab, full calendar `/partner/calendar`, checklists, reports, invoices (table style), analytics; English runs left to right; plain sans titles.
- [x] Screens 8–13: reviews, activity log, pricing, packages, profile (bank and document fields untouched), notifications.
- [x] Invoices filter «ملغاة» shows the real cancelled count (Omar approved).
- [ ] Sign-in pages (`/partner/login`, `/register`, `/forgot-password`, `/status`) — Omar: with batch 4, later.
- [x] Day manager opens from the overview (Omar approved the fix).

## Phase 7 «ثبّت طلبك» and «لوحة زواجك»
- [x] Phase 4 follow-ups: «داخل الباقة» in the package studio strip, locked kosha tab with a package, store bar line.
- [x] Three-step confirmation saving through the existing tables; device-only dashboard; read-only «الطلبات» admin page.
- [ ] Status and account link for requests — waits on Ahmad (database change).
- [ ] Part D tracking `submit_request` — waits on Phase 6.

## Phase 4 decor studio «صمّم تنسيقك»
- [x] Phase 3 follow-up: «داخل باقتك» on venue and kosha cards when a package is in the order.
- [x] Three-piece 3D studio opened from store photos, the cross-sell cube button and the package window; design saved into the order line and WhatsApp.
- [ ] Omar's review of the made-up English labels and of the 3D look on a real mid-range phone — waits on the owner.

## Phase 3 owner follow-up
- [x] Apply the approved 10% discount to every individual service alongside a package and verify totals and WhatsApp.
- [x] Hide the old homepage search, keeping its code unused, and verify the services section remains.

## Smart service availability — isolated audit and corrections
- [x] Audit all customer discovery, partner calendar and admin visibility paths.
- [x] Prepare shared option-scoped availability candidates without production changes.
- [x] Run synthetic query/booking/concurrency and affected Phase 1 regression tests.
- [x] Deliver Arabic evidence report, limitations and rollback compatibility; stop before production.
- [x] Wire real discovery screens + admin operational view in an isolated app copy and run isolated browser checks (42/42).
- [x] Isolated UI completion: safe calendar cancel, wizard section choice, draft conflict, 36/36 UI browser tests.
- [ ] Map catalog items to real vendor calendars — waits on the business supplying verified item→provider links.
- [ ] Production rollout of 001–015 + overlay — waits on backup gate and explicit approval.

## Kosha design studio (approved with modifications; frontend + review/ candidates only)
- [x] Phase 1 — shared DesignV2 engine: cm layout, history (50), validation, presets, V1 migration, spec/export.
- [x] Phase 2 — interactive 2D editor: layers, selection, drag/keyboard anchors, resize handles, overlap warnings, 4 flower shapes.
- [x] Phase 3 — studio shell: /studio page + existing entry points, desktop split, mobile bottom sheet, toolbar, price split, save into existing request flow.
- [x] Phase 4 — 3D preview (R3F 8): lazy, fallback, selection, materials, lighting, camera presets.
- [x] Phase 5 — free CC0 assets + swap-ready model slots + credits.
- [x] Phase 6 — review/decor-studio/ partner inventory, design link, server pricing, partner review UI, isolated tests.
- [x] Phase 7 — regression tests, 1280/390 screenshots, keyboard, reduced motion, bundle size; final report.
- [x] Realistic 3D benchmark (reference K-H10): CC0 scanned classic sofa, candelabra, vase; hall HDRI lighting; soft shadows, AO, filmic grade; pleated panels, draped curtains, moulded arches, petal-built flowers; before/after report.
- [ ] Premium 3D models (curved/modern catalog sofas, carved arch, scanned flowers, baked drapery) — waits on purchase/commission approval.
- [ ] Apply review/decor-studio candidates (inventory, design link, server quote, partner screen) — waits on separate approval; partners must enter inventory.

## Auth hardening — Phase 1B (review-only; nothing deployed)
- [x] Validate sessions on an isolated real auth server: binding, duplicates, persistence, refresh, logout, reset, role isolation.
- [x] IP / network / phone+IP / global limits with privacy-safe digests and events (candidate 002).
- [x] Partner enumeration: generic register/reset sends, notice SMS, timing padding, pre-registration guard.
- [x] Admin governance candidate (003 + rollback + admin UI patch), tested on the isolated auth server.
- [x] Read-only migration ledger/drift comparison; SMS readiness; lint review; report.
- [ ] Register tekillah.app with null MX — waits on business owner.
- [ ] SMS provider, sender ID, secrets — waits on business owner.
- [ ] Magic-link exchange validation on an isolated draft — platform blocks agent-run link minting; needs a person.
- [ ] Read live auth settings and disable public sign-up — waits on owner.
- [ ] Approve and apply 001+002, then 003 — waits on separate approvals.


## Single-service search — phase 4 and full review
- [x] Add catalog search, sorting, categories, responsive cards and service details/gallery.
- [x] Link add-to-package with the shared selection and immediate service sheet.
- [x] Review phases 1–4; fix incompatible studio bases, manual-choice preservation, image-signal removal and invalid-hall submission without rewriting existing content.
- [x] Verify homepage placement, search, pricing, unavailable halls and package preservation on desktop/mobile/tablet; 43 tests pass, studio save/cancel and wizard skip/manual flow verified. Existing Mission section retained to preserve content; real provider names remain pending as stated in the supplied brief.

## Intelligent packages — phase 3
- [x] Add validated local understanding, photo palette matching, ranking and taste-preserving budget fitting.
- [x] Add server-only Lovable AI matching with graceful fallback and explicit skip.
- [x] Add wizard package step and editable understanding strip across package views.
- [x] Verify reference phrases, all tiers, wizard paths and live AI response; 35 tests pass, mobile and fallback checked, receipt verified with a local mock only.

## Decor experience — phase 2
- [x] Add shared decor vision, reference SVG and coordinator call requests with secure linking.
- [x] Add DecorChoice, coordinator dialog and live decor studio without replacing existing content.
- [x] Integrate service sheet, wizard services, summary, WhatsApp and receipt timeline.
- [x] Verify nested dialogs, pricing, persistence and 390px layout; 22 automated tests pass, request receipt tested locally without real orders.

## Catalog packages — phase 1
- [x] Add exact catalog, pricing and shared package state without editing wizard.
- [x] Add three homepage cards, package page, service sheet and full gallery.
- [x] Save package requests securely and display confirmation/payment schedule.
- [x] Verify prices, interactions, all 83 photo paths and 390px layout; test request confirmation with a local mock only.

- [x] Swap Navbar logo to left and menu button to right.
- [x] Add login/logout button to the site menu sheet with auth wiring.
- [x] Remove the "Join as a service provider" secondary CTA from the Hero.
- [x] Reduce Hero primary CTA width by 50% on mobile.
- [x] Remove the gold border/frame from the Navbar primary CTA.
- [x] Reduce Navbar height by ~25% on mobile only.
- [x] Copy ProblemSolutionAbout and OccasionsSection content/style into the About page.
- [x] Remove DashboardPreview section from homepage.
- [x] Refine only the `/` customer home visual identity, typography, and responsive sizing.
- [x] Verify the `/` home page at 375px, 768px, and 1440px in Arabic and English; pass build/typecheck.
- [x] Match the Customer Home typography hierarchy to the verified Cerimonia reference system.
- [x] Apply the new warm-stone Customer Home palette while preserving Tklh green.
- [x] Re-verify `/` at 375px, 768px, and 1440px in Arabic and English; pass build/typecheck.

## Partner portal — cancellation & invoices
- [x] Booking cancellation with mandatory reason, actor and timestamp (migration 0003).
- [x] Cancelled/rejected bookings release the exact section they held (DB `refresh_booking_availability` is the single source of truth).
- [x] Section-aware calendar colours.
- [x] Manual invoice PDF with CR/VAT/customer/status/provider. No WhatsApp sending.
- [x] Monthly report page with Excel export (migration 0004 vendor_expenses).
- [x] Packages + seasonal offers manager inside the Bookings tabs.

## Phase 1 — security & structure
- [x] Edge functions auth-hardened; SECURITY DEFINER grants tightened (0005, 0006).

## Phase 2 — availability single source of truth
- [x] `availability_for_dates` RPC + shared rules used by partner calendar and customer search (0007).

## Phase 3 — partner auth & registration
- [x] Phone+password login, OTP-verified registration, password reset (edge fn `partner-auth`).
- [x] Application intake + admin-only approval RPC (0008).
- [x] Private document storage verified; cross-partner reads blocked.
- [x] Fix role-resolution race that bounced approved partners off portal pages.
- [x] Delete all test accounts / applications / storage objects created during verification.
- [ ] Real SMS provider (blocked: external integration; devCode is NOT SMS).

## Phase 4 — partner core portal
- [x] Unified partner shell: logo + chair + «لوحة تحكم الشريك» on every partner page.
- [x] Persistent notifications bell top-left across the portal.
- [x] Sidebar limited to Overview / Bookings / Reviews / Reports / My data; other tools folded into sections.
- [x] Overview metrics: occupancy %, monthly revenue, confirmed bookings, rating, upcoming + pending bookings, compact calendar.
- [x] Partner data isolation verified end to end; legacy routes kept as aliases.
- [x] Mobile/desktop smoke, build/typecheck/tests/lint.

## Phase 5 — booking engine & cancellation
- [x] Full lifecycle verified: pending → confirmed/rejected → completed/cancelled, rows never deleted.
- [x] Cancellation = status change with mandatory reason, timestamp, actor and actor role (customer/vendor/admin).
- [x] Cancelling releases only the held section; rejected/cancelled pending leaves no ghost availability (DB scenarios 1–8).
- [x] Double-booking blocked in the database (migration 0009 `prevent_double_booking`): same section, `both`, pending vs confirmed, and the vendor's own manual blocks.
- [x] Requested section now stored on customer bookings so a men-only request no longer holds the whole venue.
- [x] Friendly conflict message instead of a raw database error.
- [x] DB scenarios run inside a rolled-back transaction — no test data left behind (verified 0 rows).

## Phase 6 — manual booking + mandatory invoice
- [x] Manual booking is partner-only, scoped to the signed-in partner's own vendor id (RLS on `vendor_availability` / `vendor_invoices`).
- [x] Full field set: customer name + phone, event type, date, time, section (men/women/both), package/service, price, discount, VAT toggle, final total, payment status, notes.
- [x] Invoice is mandatory: no manual booking is saved without an issued invoice number; name, phone, event type and a positive price are required.
- [x] Invoice PDF carries provider establishment name, VAT number, CR/freelance on-file flag, customer name/phone, booking + invoice number, event type/date/time/section, package, price/discount/subtotal/VAT/total and payment status.
- [x] Provider name printed in the invoice corner (top-right) and footer.
- [x] Download-only PDF — no WhatsApp/SMS automation.
- [x] Availability stays the single source of truth; section statuses follow the chosen section, and the DB double-booking guard (0009) still blocks conflicts.
- [x] Typecheck, tests (8/8) and build pass.

## Phase 7 — packages / seasonal offers / reports / reviews
- [x] Migration 0010: packages gain sort_order, section, duration_hours, cancellation_policy, available_days, image_url, archived; pricing rules gain old_price, offer_price, terms, section, available_days, image_url.
- [x] Packages: create/edit/activate/deactivate/reorder; delete only when no booking references the package, otherwise archive (history preserved) with restore.
- [x] Seasonal offers: create + edit + activate/stop with old/offer price, auto discount %, section, available days, terms, image.
- [x] Reports already compute revenue/expenses/net/bookings/avg value/occupancy from real data with Excel export; partner-scoped.
- [x] Reviews: partner sees only own vendor reviews via SECURITY DEFINER RPC (display name only), reply/edit/delete under ownership RLS, reports go to admin moderation, profanity filter (no AI claim).
- [x] RLS verified in DB: another partner sees 0 rows and updates 0 rows on a partner's package; test row cleaned up.
- [x] Typecheck clean, tests 8/8, lint clean (pre-existing warnings only), build OK.

## Phase 8 — notifications
- [x] Partner-scoped feed (own vendor bookings/payments/reviews/profile/packages only); admin + customer notices filtered out.
- [x] New booking request = persistent ringing alert on every partner page, derived from `bookings.status = 'pending'` (not read state) — clears only on accept/reject. Verified in browser: visible while pending, gone after rejection.
- [x] Every notification links to its record (`partnerLinkFor`): bookings / reviews / reports / pricing / profile / calendar; clicking marks it read.
- [x] Unread counts + timestamps kept, realtime inserts on unique channels (layout + page listeners coexist).
- [x] Isolation verified in DB: another user's notification is invisible (0 rows) under RLS; partner data of a foreign vendor returns 0 across packages/offers/bookings/expenses/invoices/reviews.
- [x] No WhatsApp/SMS. Customer/Admin design untouched. Partner sidebar still five entries.
- [x] All QA data removed (temp vendor, booking, notifications, role) and vendor ownership restored.
- [x] Offer-expiry, calendar (confirmed events ≤ 7 days) and financial (uncollected balance) alerts added to the persistent partner alert strip, each linking to its section.
- [x] `getMyVendor` now takes the oldest profile deterministically instead of failing when an account owns several vendor profiles.
- [x] Gates re-run after last edit: typecheck clean, vitest 8/8, build OK, eslint 42 (6 pre-existing errors). Browser smoke desktop 1440 + mobile 375 with a real signed-in session: all partner pages load, alert strip renders all four alert types, alert navigates to /partner/bookings, no horizontal overflow.



## Phase 9+ (later, in order)
- [x] Phase 9 — Customer Home visual refinement and full verification; Arabic/English browser smoke passed at 375/768/1440 with no overflow or home-page console/runtime errors.
- [x] Phase 10 — Full QA / Red Team.
  - [x] Booking engine DB scenarios: duplicate men blocked, `both` blocked over a booked men section, women section allowed same day, availability recomputed per section, cancelled men section re-bookable. All test data rolled back (row counts unchanged).
  - [x] Red Team as a signed-in customer: foreign vendor/package/booking/invoice reads return 0 rows, foreign updates affect 0 rows, role escalation insert 403, platform_settings write 403, admin RPC forbidden, `get_vendor_private` of a foreign vendor empty.
  - [x] Anon REST sweep: only `vendors_public`, `vendor_ratings_summary`, `platform_settings_public` readable; `platform_settings`, `reviews`, `vendor_pricing_rules` 401; all owner-scoped tables return empty.
  - [x] Bug fixed: public views `platform_settings_public` and `vendor_ratings_summary` were unreachable for guests/customers (VAT, currency, rating averages). Migration `0011_phase10_fix_public_views.sql` set `security_invoker = false` + SELECT grants; verified 200 via REST.
  - [x] Footer social icons and the home section placeholder made ref-safe (`forwardRef`).
  - [x] Gates after last edit: typecheck clean, vitest 8/8, build OK, eslint 42 problems (6 pre-existing errors, 36 warnings) — no new findings.
  - [x] Browser smoke with a real signed-in session at 1440 and 375 over 13 routes (customer, partner, admin, checkout): no page errors, no horizontal overflow, guards redirect correctly (`/auth` → `/`, `/partner/*` → `/partner/status` for a non-partner account).
  - [x] Known pre-existing dev-only console warning: framer-motion 12 on React 18 emits "Function components cannot be given refs" across all pages; no runtime impact, no production effect.
- [x] Phase 11 — Final Audit (last phase).
  - [x] Architecture: no UI file imports the database client (only `src/domain/*`); customer shell imports no partner/admin screens; host-based shells (`resolveShell`) + path aliases intact. Same domain services back a future iOS/Android client with no data migration.
  - [x] Security: every sensitive public table has RLS policies (`phone_otp_challenges` intentionally policy-less, edge-function only); all 6 storage buckets have policies; no secrets in client code; admin access resolved by the DB (`has_role`), the client allowlist only triggers a self-heal that RLS can refuse.
  - [x] Business logic re-verified live then rolled back: duplicate men section blocked, `both` blocked over a booked men section, women section allowed same day, availability `booked/pending` per section, cancelled men section returns to free. Zero leftover rows.
  - [x] Data integrity: migrations 0000-0012 applied in order; no test/seed data (12 real approved vendors, 1 booking, 1 invoice, 1 payment, 0 packages).
  - [x] Bug fixed: `/admin` was the only protected route without the shared guard — a non-admin reached the console URL (page-level check blocked the data, but the redirect was missing). Now wrapped in `RequireAdmin`; verified in browser that a non-admin session is redirected to `/`.
  - [x] Hardening migration `0012_phase11_final_audit_hardening.sql`: revoked anon EXECUTE on `approve_vendor_application`; added the 4 missing foreign-key indexes (`bookings.package_id`, `customer_leads.booking_id`, `customer_leads.event_id`, `timeline_milestones.event_id`).
  - [x] Gates after last edit: typecheck clean, vitest 8/8, build OK, eslint 42 problems (6 pre-existing errors, 36 warnings) — nothing new. Browser smoke at 1440 and 375 across 13 public + 10 authenticated routes: no page errors, no horizontal overflow, guards redirect correctly.
  - [x] The "Function components cannot be given refs" console warning was traced by elimination (toasters, RoleSwitcher, MotionConfig, HelmetProvider, ThemeProvider, TooltipProvider, AuthProvider all removed in turn and it persisted): it originates outside app code in the dev preview layer. Dev-only, no production effect.

## Remaining blockers
- [x] Unified booking colours across the partner overview, full-year calendar, and booking lists: men blue, women purple, both green, pending orange, free cream.
- [x] Single-section dates render as split squares (booked section colour + cream available half) in both the overview month and full-year calendar; both sections remain solid green.
- External integration: no real SMS provider connected (needs an account from the owner). The code path is isolated in `supabase/functions/_shared/sms.ts`.
- Production setup: domain/DNS wiring still deferred to the very end per user request.
- Code: 6 pre-existing eslint errors + 36 warnings (unused directives / missing hook deps) — cosmetic, tracked, no functional impact.




## Production readiness + domain/DNS preparation (no new features)
- [x] Host routing prepared for three audiences: `tklh.sa` → customer, `partner.tklh.sa` → partner, `admin.tklh.sa` → admin; `www.tklh.sa` and every other host consolidate on `tklh.sa`; localhost and Lovable preview still mount all shells. Covered by `src/test/shell.test.ts` (4 assertions).
- [x] Production bug fixed: the canonical-domain redirect in `src/main.tsx` treated only `tklh.sa` as canonical, so `partner.tklh.sa` and `admin.tklh.sa` would have bounced visitors to the storefront and the subdomains could never have worked. It now keeps traffic on whichever production host was requested and only forces HTTPS.
- [x] The partner and admin hosts now emit `noindex, nofollow` at runtime so the back-office surfaces stay out of search results; the public storefront keeps its indexable tags, robots.txt and sitemap.
- [x] Environment: `.env` holds the Cloud URL, project id and publishable key (public by design, protected by RLS); no private key in client code. Backend secrets present: LOVABLE_API_KEY, Supabase URL/keys, Google Search Console connector.
- [x] Auth redirects use `window.location.origin`, so password reset works from whichever host the user started on — no hardcoded domain. Partner sign-in/registration goes through the phone-OTP edge function and needs no email redirect.
- [x] Project is published, visibility public, backend live (single Cloud instance for preview and production).
- [x] Gates after last edit: typecheck clean, vitest 12/12, build OK, eslint 42 problems (6 pre-existing errors, 36 warnings) — nothing new. Browser smoke at 1440 and 375 over 7 routes: no page errors, no horizontal overflow, guards redirect correctly.

### Manual steps for the owner (not done from inside the project)
- DNS for the two new subdomains, at the domain registrar / DNS provider:
  - `A` record, name `partner`, value `185.158.133.1`
  - `A` record, name `admin`, value `185.158.133.1`
  - plus the `TXT` verification record Lovable shows when each subdomain is added in Project Settings → Domains.
- Add `partner.tklh.sa` and `admin.tklh.sa` in Project Settings → Domains (Connect Domain), then wait for verification and SSL.
- Keep `tklh.sa` as the Primary domain; `www.tklh.sa` already redirects to it.
- After the subdomains go live, confirm password-reset links from those hosts are accepted by the auth redirect allowlist.
- Connect a real SMS provider (still the only external-integration blocker).

## Invoices, accounting & batches 1–4
- [x] Batch 1 — money safety: only the owning partner or an admin can change a booking's status, paid amount or price; a payment can never exceed the remaining balance; payments accumulate into the booking; confirming a booking issues its tax invoice automatically; cancelling a booking (or deleting a manual hold) cancels its invoice (migration 0019).
- [x] Batch 1 — every manual invoice is tied to its calendar day, so removing the hold cancels the invoice.
- [x] Batch 2 — service switcher for partners owning several services; wording follows the trade (hall / catering / photography / cars / DJ / decor).
- [x] Batch 2 — standalone invoice from the invoices page now supports deposit + final-payment date and prints the full invoice (logo, tax number, IBAN, accepted methods, cancellation policy); "تسجيل سداد المتبقي" settles the invoice and its booking together; cancelled invoices are labelled and excluded from receivables.
- [x] Batch 2 — pending-request alert turns red and shows the waiting hours once a request passes 12 hours.
- [x] Batch 3 — public service page `/v/:vendorId`; the partner's WhatsApp share link points at it.
- [x] Batch 3 — every customer booking is attached to an event automatically, so the customer's events page is never empty.
- [x] Batch 4 — hourly trades (photography, cars, DJ) book by time slot: start + end time, several bookings a day, overlapping slots refused, no men/women split.
- [x] Batch 4 — joint bookings: per-provider slot prices in admin packages, customer multi-pick kept, admin alerted + same-trade replacement on rejection, shared event-day schedule (each provider edits own slots) — migration 0020.
- [ ] Final-payment reminders to customers (blocked: no SMS/WhatsApp provider connected).

## Linkage fixes (5 phases)
- [x] 1 Checkout no longer writes the booking's paid amount; the server trigger does it.
- [x] 2 "ابدأ الحجز" on a provider page carries the provider + pre-selects its service in the planner.
- [x] 3 Customer bookings update live with a toast when the provider confirms/declines.
- [x] 4 Hourly trades (photography, cars, DJ) no longer lock the whole day; halls/catering/decor keep sections (migration 0021).
- [x] 5 Partner gets a notification when admin releases a payment.

- [ ] Phase 1 production rollout — blocked on: backup confirmation, storage backup, explicit production approval
- [x] Phase 1 isolated tests done (62/62) — report review/phase1-db/REPORT.md
- [x] Phase 1 final isolated completion — wizard autosave, explicit booking/closure actions (016), hourly UI tests, admin catalog mapping (017); report review/phase1-db/FINAL_ISOLATED_COMPLETION_REPORT.md
- [ ] Catalog mapping data — blocked on: the admin team choosing real vendor links in the mapping screen after production rollout
- [x] Invitations: Arabic/English for all 15 imported designs (wording applied from outside, design pages untouched), builder + gallery in both languages, guest AR/EN switch

- [x] Phase 8 batch 2: `/v/:vendorId` restyled; Tklh price and «أضف لطلبك» only for a venue whose name is exactly a price-file venue (Omar's rule), otherwise «اسأل عن التوفر». Today no provider name matches exactly.
- [x] Phase 8 batch 3: planner result summary restyled like «راجع طلبك»; numbers and logic unchanged.
- [x] Planner result: a selected package shows its fixed price and contents without line prices (Omar, 7 Dec 2026).
- [x] Phase 8 batch 4: `/auth`, the four partner sign-in pages and the legal pages restyled (centred card, chair mark, contents list); wording and sign-in logic unchanged.
- [x] Phase 8 batch 5: `/checkout`, `/success`, `/invoice`, `/dashboard` checked; spacing fixes only (invoice toolbar on phones, consent tick box, visitor dashboard tabs and padding).
- [ ] Waiting on Omar: `/forgot-password` and `/reset-password` restyle.
- [x] Replica R2, screens 1 to 4: package window, services store, suggestion strip and 3D studio, order pill and drawer follow the final model; checkout and invoice leftover claims removed.
- [x] Replica R2, screens 5 to 7: the three «ثبّت طلبك» steps, «لوحة زواجك» and its tabs, window open/close motion; driver ticked by default (Omar).
- [ ] Later pass: dark mode across the customer site; the package window's card-to-window opening effect.
- [x] Replica R3: dark mode across the site with the sun/moon switch (saved as `tklh-theme`).
- [x] R4: partner portal in the site's look (floating side panel, phone bars, new overview, chips, sign-in pages), all 17 routes checked at 390 and 1440 in light and dark with a simulated partner.
- [ ] Waiting on Omar (R4): the model parts with no data behind them (reply deadline, «مستحق لك», per-day price table, search, men/women guest split) and the long dash in the overview subtitle.

## R5 planner replica
- [x] Planner presentation and primary bilingual screens; engine totals and saved choices preserved.
- [x] Omar confirmed «زواجك / مناسبتك» wording and approved guest sliders 0–1,000 (step 10), counters still capped at 5,000.
- [x] Four steps checked at 390/1440 in light/dark; English primary screens and dinner/request windows checked; report lists remaining nested-window limitations.
- [x] Request handoff: Omar chose today's short name/phone window, preserving its submission and planner total.
- [x] Self-build card: Omar chose to keep it clickable and working.

## R3 approved follow-up (after R5)
- [x] Apply 66% dark muted ink across scopes; preserve all light styles and survey styling/no switch.
- [x] Verify computed muted colours, light-mode equality and survey exception.

## R7 planner for every occasion + loading
- [x] Step 1 per occasion (bands, guests, details block, seating, summary card row), step 3 placeholders
- [x] Result page for every occasion (prices: weddings only, Omar 10 Dec 2026)
- [x] Date picker, «وضمان»/«ليلتك» wording
- [x] Loading: no logo loader, preloads, page cross-fade, background loading, loading shapes, timing before/after
- [x] Walked every occasion at 390/1440, light/dark, Arabic/English (28 runs)
- [x] Omar answered in R8: the model's seven wedding bands; «مضمون», «أول منصة», «أفضل المزودين» and the about long dashes removed.

## R8 planner against the latest model + popovers
- [x] Reference replaced by planner-final.js / journey-final.css and the seven final pictures; planner styles regenerated
- [x] Step 1 quick guest pills, glide to the first field, seven wedding bands; step 3 «كيف تبي تنسيقك؟» (3D card with Omar's picture); result arch cards that open in place
- [x] One list/date picker/menu at a time, opens under its field inside the screen, dark colours; native date fields follow
- [x] Words: «مضمون», «أول منصة», «أفضل المزودين», about long dashes
- [x] Walked wedding and birthday at 390/1440 light/dark; English and 768/1024/1920 checked for the new parts
- [ ] Waiting on Omar: per-guest price line, venue capacity label («حتى N ضيف»), «خلّها ضمن ميزانيتي» button, budget shown in the result header, «خلال 24 ساعة» on the coordinator card, home «احجز الباقة» landing straight on the result, other «أفضل المزودين» texts outside the about section
