"""Phase 2 ISOLATED cross-portal browser workflow: fake customer(s), two fake partners, fake admin.
Reuses the Phase 1 fail-closed gate + request guard (only 127.0.0.1:8091 and :54400 reachable).
Prereq: review/harness/reset_browser.sh review/phase2/migrations/018_booking_lifecycle.sql
"""
import asyncio, json, re, sys, time
from pathlib import Path
_P1 = Path(__file__).resolve().parents[2] / "phase1-db/tests/browser"
__file__ = str(_P1 / "iso_ui.py")
exec(open(_P1 / "iso_ui.py").read().split("async def main():")[0])   # gate + guard + helpers
_HERE = Path(__file__).resolve().parent if False else Path(__import__("os").path.dirname(__import__("os").path.abspath(sys.argv[0])))
SHOTS = _HERE / "screenshots"; SHOTS.mkdir(exist_ok=True)
SESS["partner2"] = requests.get(f"{GW}/__iso/session/partner2", timeout=5).json()
C1, B1, B2 = "00000000-0000-0000-0000-0000000000c1", "00000000-0000-0000-0000-0000000000b1", "00000000-0000-0000-0000-0000000000b2"
D = "2030-06-04"          # Tuesday
MAP_DAY = "2030-06-11"    # Tuesday, for mapped catalog availability
if sql("select count(*) from pg_proc where proname='booking_transition'") != "1":
    print("ABORT: 018 not applied to the synthetic browser DB"); sys.exit(2)

def hist(b): return sql(f"select string_agg(coalesce(from_status::text,'-')||'>'||to_status||':'||actor_role, ',' order by created_at) from booking_status_history where booking_id='{b}'")

async def partner_accept(pg, tag, service=None):
    await pg.goto(APP + "/partner/bookings")
    if service:
        await pg.get_by_role("button", name=re.compile("^" + service)).click()
    btn = pg.get_by_role("button", name="موافقة")
    await expect(btn).to_have_count(1, timeout=25000)
    await pg.screenshot(path=str(SHOTS / f"p2_{tag}_before.png"))
    await btn.click()

async def wait_sql(qs, want, tries=50):
    v = sql(qs)
    for _ in range(tries):
        if v == want: return v
        await asyncio.sleep(0.3); v = sql(qs)
    return v

async def detail_for(page, name):
    prov = page.locator("#tklh-providers")
    await prov.scroll_into_view_if_needed(timeout=30000)
    await prov.get_by_role("button", name=re.compile("قاعات")).first.click()
    card = prov.locator(".pv-card").filter(has_text=name).first
    await expect(card).to_be_visible(timeout=15000)
    await card.click()
    dlg = page.get_by_role("dialog"); await expect(dlg).to_be_visible(timeout=10000)
    return dlg

async def guest_on(browser, day):
    g = await signed_in(browser, "anon")
    plan = {"version": 1, "savedAt": int(time.time() * 1000), "city": "Riyadh", "eventType": "wedding", "date": day, "men": 50, "women": 50,
            "selected": ["hall"], "vision": "", "selectedChips": [], "budgetMode": None, "budget": 0, "allocations": {}, "enabledServices": {},
            "picks": {}, "packageSelection": None}
    await g.evaluate("p => localStorage.setItem('tekillah_draft_plan', JSON.stringify(p))", plan)
    await g.goto(APP + "/")
    return g

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        probe = await signed_in(browser, "anon")
        mod = await probe.evaluate("fetch('/src/integrations/supabase/client.ts').then(r=>r.text())")
        record("P2-ISO served client has no hosted-backend reference", not any(m in mod for m in PROD_MARKERS[:2]))
        if any(m in mod for m in PROD_MARKERS[:2]): sys.exit(2)

        # 1. customer request (REST with the customer's own session; same insert the app performs)
        st, out = api("customer", "POST", "bookings", {"customer_id": C1, "vendor_id": HALL, "event_date": D, "total_price": 1500, "booking_section": "men"}, prefer="return=representation")
        A = out[0]["id"] if st == 201 else None
        record("W1 customer request created as pending (REST, customer session)", st == 201 and out[0]["status"] == "pending", (st, str(out)[:120]))
        st, out = api("customer", "POST", "rpc/booking_transition", {"_booking_id": A, "_to": "confirmed"})
        record("W1a customer cannot self-confirm through the API", st >= 400 and "booking_transition_denied" in json.dumps(out), (st, str(out)[:100]))

        # 2. partner A accepts in the real partner bookings screen
        pa = await signed_in(browser, "partner")
        await partner_accept(pa, "partnerA")
        v = await wait_sql(f"select status from bookings where id='{A}'", "confirmed")
        record("W2 partner A clicks «موافقة» → confirmed in DB", v == "confirmed", v)
        record("W2a history pending>confirmed by vendor", hist(A) == "->pending:customer,pending>confirmed:vendor", hist(A))
        inv = sql(f"select status||'|'||total from vendor_invoices where booking_id='{A}'")
        record("W2b invoice issued with the booking total", inv.endswith("|1500.00") and not inv.startswith("cancelled"), inv)

        # 3. customer sees it confirmed and cancels in the real dashboard
        cu = await signed_in(browser, "customer")
        await cu.goto(APP + "/dashboard")
        await cu.get_by_role("tab", name="مزودينك").click()
        card = cu.locator("div").filter(has_text="قاعة تجريبية").filter(has=cu.get_by_role("button", name="إلغاء الحجز")).last
        await expect(card).to_be_visible(timeout=25000)
        await cu.screenshot(path=str(SHOTS / "p2_customer_dashboard.png"))
        await card.get_by_role("button", name="إلغاء الحجز").click()
        dlg = cu.get_by_role("dialog"); await expect(dlg).to_be_visible(timeout=10000)
        await dlg.get_by_text("تغيّر تاريخ المناسبة").click()
        await dlg.get_by_role("button", name="تأكيد الإلغاء").click()
        v = await wait_sql(f"select status||'|'||cancelled_by_role||'|'||cancellation_reason from bookings where id='{A}'", "cancelled|customer|تغيّر تاريخ المناسبة")
        record("W3 customer cancels in dashboard → cancelled, stamped customer, reason kept", v == "cancelled|customer|تغيّر تاريخ المناسبة", v)
        record("W3a invoice kept as cancelled", sql(f"select status from vendor_invoices where booking_id='{A}'") == "cancelled")
        record("W3b men section released for customers", sql(f"select coalesce((select coalesce(men_status::text,status::text) from vendor_availability where vendor_id='{HALL}' and date='{D}'),'free')") == "free")

        # 4. partner A is told, in the partner notifications screen
        await pa.goto(APP + "/partner/notifications")
        try:
            await expect(pa.get_by_text("ألغى العميل الحجز").first).to_be_visible(timeout=20000); seen = True
        except Exception: seen = False
        await pa.screenshot(path=str(SHOTS / "p2_partnerA_notifications.png"))
        record("W4 partner A sees «ألغى العميل الحجز» in notifications", seen)

        # 5. admin reassigns (no admin UI button exists for this RPC: called with the admin session)
        st, out = api("admin", "POST", "rpc/admin_replace_booking_vendor", {"_booking_id": A, "_new_vendor_id": HALL2})
        Bk = out if isinstance(out, str) else None
        record("W5 admin reassigns to partner B (RPC, admin session)", st == 200 and bool(Bk), (st, str(out)[:80]))
        st, out = api("partner", "POST", "rpc/admin_replace_booking_vendor", {"_booking_id": A, "_new_vendor_id": HALL2})
        record("W5a partner cannot reassign", st >= 400, st)

        # 6. partner B accepts in their own screen; partner A cannot see it
        pb = await signed_in(browser, "partner2")
        await partner_accept(pb, "partnerB", "قاعة تجريبية ٢")
        v = await wait_sql(f"select status from bookings where id='{Bk}'", "confirmed")
        record("W6 partner B clicks «موافقة» → confirmed", v == "confirmed", v)
        record("W6a invoice under partner B with same total", sql(f"select vendor_id||'|'||total from vendor_invoices where booking_id='{Bk}' and status<>'cancelled'") == f"{HALL2}|1500.00")
        st, rows = api("partner", "GET", f"bookings?id=eq.{Bk}&select=id")
        record("W6b partner A cannot read partner B booking", st == 200 and rows == [], rows)
        st, rows = api("partner2", "GET", f"vendor_invoices?vendor_id=eq.{HALL}&select=id")
        record("W6c partner B cannot read partner A invoices", st == 200 and rows == [], rows)
        st, rows = api("customer2", "GET", f"bookings?id=in.({A},{Bk})&select=id")
        record("W6d another customer cannot read these bookings", st == 200 and rows == [], rows)
        st, rows = api("partner2", "GET", f"booking_status_history?booking_id=eq.{A}&select=id")
        record("W6e partner B cannot read partner A booking history", st == 200 and rows == [], rows)

        # 7. partner A manual booking + admin unified view (platform and manual are distinct)
        st, _ = api("partner", "POST", "rpc/set_manual_availability", {"_vendor_id": HALL, "_date": "2030-06-18", "_status": "booked", "_men": "booked", "_note": "حجز يدوي للمرحلة ٢"})
        adm = await signed_in(browser, "admin")
        await adm.goto(APP + "/admin")
        await adm.get_by_role("button", name=re.compile("^الحجوزات")).first.click()
        table = adm.get_by_label("الحجوزات التشغيلية"); await expect(table).to_be_visible(timeout=20000)
        txt = await table.inner_text()
        await adm.get_by_label("سجل الحجوزات التشغيلي").screenshot(path=str(SHOTS / "p2_admin_operational.png"))
        st, rows = api("admin", "POST", "rpc/admin_operational_bookings", {"_from": "2030-06-01", "_to": "2030-06-30"})
        kinds = sorted({(r["source"], r["kind"], r["status"]) for r in rows}) if st == 200 else rows
        record("W7 admin view: platform A cancelled, platform B confirmed, manual booking — distinct",
               st == 200 and ("platform", "customer_booking", "cancelled") in kinds and ("platform", "customer_booking", "confirmed") in kinds
               and any(k[0] == "manual" and k[1] == "manual_booking" for k in kinds), kinds)
        record("W7a admin screen renders the operational rows", "قاعة تجريبية" in txt, txt[:120])
        record("W7b manual booking not counted as a platform booking", sql("select count(*) from bookings where event_date='2030-06-18'") == "0")

        # 8. catalog → vendor mapping shown to customers (explicit admin link only)
        await adm.get_by_role("button", name=re.compile("^إدارة الباقات")).first.click()
        mcard = adm.get_by_test_id("catalog-mapping"); await expect(mcard).to_be_visible(timeout=20000)
        rows_ = mcard.locator('[data-testid^="map-row-venue:"]')
        r_map, r_free = rows_.nth(0), rows_.nth(1)
        key = (await r_map.get_attribute("data-testid")).replace("map-row-", "")
        free_key = (await r_free.get_attribute("data-testid")).replace("map-row-", "")
        from_catalog = json.loads(Path("/tmp/tklh-isolated/catalog_venues.json").read_text()) if Path("/tmp/tklh-isolated/catalog_venues.json").exists() else {}
        await r_map.get_by_role("button", name="ربط").click()
        dlg = adm.get_by_role("dialog")
        await dlg.get_by_label("المزوّد الموثّق").select_option(HALL2)
        await dlg.get_by_role("button", name="حفظ الربط").click()
        await expect(r_map.get_by_text("مخزون الشريك")).to_be_visible(timeout=10000)
        record("W8 admin links exactly one venue to verified partner B", sql("select count(*) from catalog_vendor_mappings where unlinked_at is null") == "1", key)
        name_map = from_catalog.get(key.split(":")[1]); name_free = from_catalog.get(free_key.split(":")[1])

        g = await guest_on(browser, MAP_DAY)
        d1 = await detail_for(g, name_map)
        await expect(d1.locator("[data-availability=available]")).to_be_visible(timeout=15000)
        t1 = await d1.inner_text(); await d1.screenshot(path=str(SHOTS / "p2_mapped_available.png"))
        record("W8a customer: linked venue shows preliminary availability from partner B calendar", "متاح مبدئيًا" in t1 and await d1.get_by_role("button", name=re.compile("أضفها لباقتي")).is_enabled(), t1[:160])
        record("W8b customer: linked venue labelled as partner inventory", "مخزون الشريك" in t1)
        await d1.get_by_role("button", name="إغلاق تفاصيل الخدمة").click()
        d2 = await detail_for(g, name_free)
        t2 = await d2.inner_text()
        record("W8c customer: unlinked venue still says coordinator confirms (no invented link)", await d2.locator("[data-availability=pending]").count() > 0 and "المنسق" in t2 and "متاح مبدئيًا" not in t2, t2[:160])

        st, _ = api("partner2", "POST", "rpc/set_manual_availability", {"_vendor_id": HALL2, "_date": MAP_DAY, "_status": "blocked", "_men": "blocked", "_women": "blocked", "_note": "صيانة"})
        g2 = await guest_on(browser, MAP_DAY)
        d3 = await detail_for(g2, name_map)
        await expect(d3.get_by_text("غير متاح في هذا التاريخ لدى المزوّد المرتبط")).to_be_visible(timeout=15000)
        await d3.screenshot(path=str(SHOTS / "p2_mapped_unavailable.png"))
        record("W8d after partner B closes the day, the linked venue is unavailable and cannot be added",
               st == 200 and await d3.get_by_role("button", name=re.compile("أضفها لباقتي")).is_disabled())
        st, out = api("partner", "POST", "rpc/admin_link_catalog_item", {"_catalog_item_id": free_key, "_vendor_id": HALL})
        record("W8e partner cannot create a link", st >= 400, st)

        hosted = [u for u in BLOCKED if any(m in u for m in PROD_MARKERS)]
        record("P2-ISO zero requests toward the hosted backend", not hosted, hosted[:3])
        await browser.close()
    good = sum(1 for _, o, _ in RESULTS if o)
    print(f"SUMMARY {good}/{len(RESULTS)} passed")
    (_HERE / "iso_phase2.results.txt").write_text("\n".join(f"{'PASS' if o else 'FAIL'} {n} | {d}" for n, o, d in RESULTS) + f"\nSUMMARY {good}/{len(RESULTS)}\n")
    sys.exit(0 if good == len(RESULTS) else 1)

asyncio.run(main())
