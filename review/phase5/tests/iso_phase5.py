"""Phase 5 ISOLATED end-to-end QA (two customers, two partners, admin) — concurrency, failed network
calls, refunds, suspension, access controls, negative cases. Fail-closed gate + request guard reused.
Prereq: review/harness/reset_browser.sh <018> <019> <020>
"""
import asyncio, json, re, sys, time, os
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
_P1 = Path(__file__).resolve().parents[2] / "phase1-db/tests/browser"
_HERE = Path(os.path.dirname(os.path.abspath(sys.argv[0])))
__file__ = str(_P1 / "iso_ui.py")
exec(open(_P1 / "iso_ui.py").read().split("async def main():")[0])
SHOTS = _HERE / "screenshots"; SHOTS.mkdir(exist_ok=True)
SESS["partner2"] = requests.get(f"{GW}/__iso/session/partner2", timeout=5).json()
C1, C2 = "00000000-0000-0000-0000-0000000000c1", "00000000-0000-0000-0000-0000000000c2"
HOURLY = "00000000-0000-0000-0000-0000000000a7"
for need in ["booking_transition", "protect_vendor_fields_on_insert", "admin_verify_audit_chain"]:
    if sql(f"select count(*) from pg_proc where proname='{need}'") != "1":
        print(f"ABORT: {need} missing — apply 018/019/020 to the synthetic browser DB first"); sys.exit(2)
NOT_TESTED = []

def book(who, cust, vendor, day, section=None, start=None, end=None, price=1500):
    body = {"customer_id": cust, "vendor_id": vendor, "event_date": day, "total_price": price}
    if section: body["booking_section"] = section
    if start: body.update(start_time=start, end_time=end)
    return api(who, "POST", "bookings", body, prefer="return=representation")

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        probe = await signed_in(browser, "anon")
        mod = await probe.evaluate("fetch('/src/integrations/supabase/client.ts').then(r=>r.text())")
        record("E-ISO served client has no hosted-backend reference", not any(m in mod for m in PROD_MARKERS[:2]))

        # ---------- concurrency ----------
        with ThreadPoolExecutor(8) as ex:
            rs = list(ex.map(lambda i: book("customer" if i % 2 else "customer2", C1 if i % 2 else C2, HALL, "2030-07-02", "men"), range(8)))
        wins = [r for r in rs if r[0] == 201]
        record("C1 8 parallel requests for the same hall section/date → exactly one accepted", len(wins) == 1, [r[0] for r in rs])
        record("C1a losers get a conflict error, not a silent duplicate", all("conflict" in json.dumps(r[1]).lower() or r[0] in (409, 400) for r in rs if r[0] != 201), [str(r[1])[:60] for r in rs if r[0] != 201][:2])
        with ThreadPoolExecutor(2) as ex:
            rs = list(ex.map(lambda a: book(a[0], a[1], HALL, "2030-07-09", a[2]), [("customer", C1, "men"), ("customer2", C2, "women")]))
        record("C2 parallel requests for DIFFERENT sections of the same hall both succeed", [r[0] for r in rs] == [201, 201], [r[0] for r in rs])
        with ThreadPoolExecutor(6) as ex:
            rs = list(ex.map(lambda i: book("customer" if i % 2 else "customer2", C1 if i % 2 else C2, HOURLY, "2030-07-03", None, f"1{i % 2}:00", "12:30", 800), range(6)))
        record("C3 6 parallel overlapping hourly requests → exactly one accepted", sum(1 for r in rs if r[0] == 201) == 1, [r[0] for r in rs])
        st, _ = book("customer2", C2, HOURLY, "2030-07-03", None, "13:00", "14:00", 800)
        record("C3a adjacent non-overlapping hourly slot still accepted", st == 201, st)
        # parallel confirm by partner + cancel by customer on one booking: final state is one of the two, history consistent
        st, out = book("customer", C1, HALL, "2030-07-16", "men"); B = out[0]["id"]
        with ThreadPoolExecutor(2) as ex:
            r1, r2 = ex.map(lambda a: api(a[0], "POST", "rpc/booking_transition", {"_booking_id": B, "_to": a[1], "_reason": a[2]}),
                            [("partner", "confirmed", None), ("customer", "cancelled", "تغيير الخطة")])
        final = sql(f"select status from bookings where id='{B}'")
        h = sql(f"select string_agg(to_status::text, ',' order by created_at) from booking_status_history where booking_id='{B}'")
        record("C4 racing confirm vs cancel: final state matches the history (no lost update)", h.split(",")[-1] == final and final in ("confirmed", "cancelled"), f"{final} | {h} | {r1[0]},{r2[0]}")
        inv = sql(f"select coalesce(string_agg(status,','),'none') from vendor_invoices where booking_id='{B}'")
        record("C4a invoice state consistent with the final booking state", (final == "cancelled" and inv in ("none", "cancelled")) or (final == "confirmed" and inv not in ("none", "cancelled")), inv)

        # ---------- failed network calls ----------
        pg = await signed_in(browser, "anon")
        async def fail_rpc(route):
            if "/rpc/service_availability" in route.request.url or "/rpc/availability_for_dates" in route.request.url: await route.abort()
            else: await guard(route)
        await pg.context.unroute("**/*"); await pg.context.route("**/*", fail_rpc)
        await pg.goto(f"{APP}/v/{HALL}")
        box = pg.get_by_label("التحقق من التوفر"); await expect(box).to_be_visible(timeout=20000)
        await box.get_by_label("التاريخ").fill("2030-07-23"); await box.get_by_role("button", name="تحقق").click()
        res = box.get_by_label("نتيجة التوفر"); await expect(res).to_be_visible(timeout=15000)
        states = [await li.get_attribute("data-state") for li in await res.locator("li").all()]
        await box.screenshot(path=str(SHOTS / "e_network_failure.png"))
        record("N1 availability read fails (network aborted) → shown as pending, never 'available'", states and all(s != "available" for s in states), states)

        pa = await signed_in(browser, "partner")
        # leave exactly one pending request for partner A so the click targets it
        for (bid,) in [r.split("|") for r in sql(f"select id from bookings where vendor_id='{HALL}' and status='pending'").splitlines() if r]:
            api("admin", "POST", "rpc/booking_transition", {"_booking_id": bid, "_to": "cancelled", "_reason": "تنظيف اختبار"})
        st, out = book("customer2", C2, HALL, "2030-07-30", "women"); P = out[0]["id"]
        record("N2-pre exactly one pending request for partner A", sql(f"select count(*) from bookings where vendor_id='{HALL}' and status='pending'") == "1")
        async def fail_patch(route):
            if route.request.method == "PATCH" and "/rest/v1/bookings" in route.request.url: await route.abort()
            else: await guard(route)
        await pa.context.unroute("**/*"); await pa.context.route("**/*", fail_patch)
        await pa.goto(APP + "/partner/bookings")
        btn = pa.get_by_role("button", name="موافقة"); await expect(btn).to_have_count(1, timeout=25000)
        await btn.click(); await asyncio.sleep(2)
        record("N2 partner accept with the network down → booking unchanged (still pending), no invoice",
               sql(f"select status from bookings where id='{P}'") == "pending" and sql(f"select count(*) from vendor_invoices where booking_id='{P}'") == "0")
        await pa.context.unroute("**/*"); await pa.context.route("**/*", guard)
        await pa.reload(); btn = pa.get_by_role("button", name="موافقة"); await expect(btn.first).to_be_visible(timeout=25000)
        await btn.first.click()
        for _ in range(40):
            if sql(f"select status from bookings where id='{P}'") != "pending": break
            await asyncio.sleep(0.3)
        record("N2a retry after the network returns → confirmed exactly once (one invoice)",
               sql(f"select status from bookings where id='{P}'") == "confirmed" and sql(f"select count(*) from vendor_invoices where booking_id='{P}' and status<>'cancelled'") == "1")

        # ---------- payments / refunds ----------
        st, pid = api("partner", "POST", "rpc/record_booking_payment", {"_booking_id": P, "_amount": 500, "_method": "mada", "_reference": "iso-1"})
        record("F1 partner records a deposit on the confirmed booking", st == 200, (st, str(pid)[:60]))
        record("F1a booking paid amount follows the payment", sql(f"select paid_amount from bookings where id='{P}'") == "500")
        st, out = api("partner", "POST", "rpc/record_booking_payment", {"_booking_id": P, "_amount": 5000, "_method": "mada"})
        record("F2 payment above the remaining total refused", st >= 400, (st, str(out)[:80]))
        st, out = api("customer2", "POST", "rpc/record_booking_payment", {"_booking_id": P, "_amount": 100, "_method": "mada"})
        record("F3 customer cannot record a payment", st >= 400, st)
        st, _ = api("customer2", "PATCH", f"payments?id=eq.{pid}", {"status": "refunded"}, prefer="return=representation")
        record("F4 customer cannot mark a payment refunded", sql(f"select status from payments where id='{pid}'") == "held")
        st, _ = api("partner", "PATCH", f"payments?id=eq.{pid}", {"status": "refunded"}, prefer="return=representation")
        record("F5 partner cannot mark a payment refunded", sql(f"select status from payments where id='{pid}'") == "held")
        st, out = api("admin", "PATCH", f"payments?id=eq.{pid}", {"status": "refunded", "refund_reason": "إلغاء", "refunded_at": "2030-07-01T00:00:00Z"}, prefer="return=representation")
        record("F6 admin refunds the payment", st == 200 and sql(f"select status from payments where id='{pid}'") == "refunded", st)
        pa_after = sql(f"select paid_amount from bookings where id='{P}'")
        record("F6a OBSERVATION: booking paid amount after refund (finding if still 500: refunds do not reduce paid_amount)", True, f"paid_amount={pa_after}")
        if pa_after == "500": NOT_TESTED.append("FINDING-F6a: refund does not reduce bookings.paid_amount / invoice paid — accounting reconciliation needed")
        record("F7 audit trail captured the refund by admin", sql(f"select count(*) from audit.events where table_name='payments' and row_id='{pid}' and actor_role='admin' and new_status='refunded'") == "1")

        # ---------- suspension ----------
        st, _ = api("admin", "POST", "rpc/admin_set_vendor_suspension", {"_vendor_id": HALL2, "_suspend": True, "_reason": "مراجعة"})
        st2, out = book("customer", C1, HALL2, "2030-08-06", "men", price=1500)
        record("S1 suspended partner: new customer booking refused", st in (200, 204) and st2 >= 400, (st, st2))
        g = await signed_in(browser, "anon"); await g.goto(f"{APP}/v/{HALL2}")
        await asyncio.sleep(4); body = await g.locator("body").inner_text()
        record("S1a suspended partner page is not offered as bookable (no availability box or not found)",
               await g.get_by_label("التحقق من التوفر").count() == 0 or "غير متاح" in body, body[:80])
        api("admin", "POST", "rpc/admin_set_vendor_suspension", {"_vendor_id": HALL2, "_suspend": False})
        st, _ = api("partner", "POST", "rpc/admin_set_vendor_suspension", {"_vendor_id": HALL2, "_suspend": True, "_reason": "x"})
        record("S2 a partner cannot suspend another partner", st >= 400, st)

        # ---------- access controls (UI) ----------
        pg2 = await signed_in(browser, "partner"); await pg2.goto(APP + "/admin")
        await expect(pg2).to_have_url(re.compile(r"/admin/unauthorized"), timeout=20000)
        record("A1 partner opening /admin is sent to /admin/unauthorized", True, pg2.url)
        cu = await signed_in(browser, "customer"); await cu.goto(APP + "/admin")
        await expect(cu).to_have_url(re.compile(r"/admin/unauthorized"), timeout=20000)
        record("A2 customer opening /admin is sent to /admin/unauthorized", True, cu.url)
        an = await signed_in(browser, "anon"); await an.goto(APP + "/partner/bookings")
        await expect(an).to_have_url(re.compile(r"login|auth"), timeout=20000)
        record("A3 anonymous opening the partner portal is sent to sign-in", True, an.url)
        cu2 = await signed_in(browser, "customer2"); await cu2.goto(APP + "/dashboard")
        await cu2.get_by_role("tab", name="مزودينك").click(); await asyncio.sleep(3)
        st, mine = api("customer2", "GET", "bookings?select=customer_id")
        record("A4 customer 2 API sees only own bookings", st == 200 and mine and all(r["customer_id"] == C2 for r in mine), len(mine) if isinstance(mine, list) else mine)
        st, rows = api("partner2", "GET", f"bookings?vendor_id=eq.{HALL}&select=id")
        record("A5 partner B cannot list partner A bookings", st == 200 and rows == [], rows)
        st, rows = api("anon", "GET", "bookings?select=id")
        record("A6 anonymous cannot list bookings", (st == 200 and rows == []) or st in (401, 403), (st, str(rows)[:60]))
        st, rows = api("customer", "POST", "rpc/admin_audit_events", {"_from": "2030-01-01", "_to": "2030-12-31"})
        record("A7 customer cannot read the audit trail", st >= 400, st)
        st, rows = api("admin", "POST", "rpc/admin_verify_audit_chain", {})
        record("A8 audit chain intact after the whole E2E run", st == 200 and rows and rows[0]["first_broken_id"] is None, rows)

        # ---------- uploads ----------
        st = requests.post(f"{GW}/storage/v1/object/vendor-documents/x.pdf", headers={"Authorization": f"Bearer {SESS['partner']['access_token']}"}, data=b"%PDF", timeout=5).status_code
        record("U0 isolated gateway refuses storage (no real storage reachable)", st == 404, st)
        NOT_TESTED.append("Uploads through the real storage service (MIME/size/public URL): NOT TESTED — no storage service in isolation; policies evaluated in phase3_storage.py")

        hosted = [u for u in BLOCKED if any(m in u for m in PROD_MARKERS)]
        record("E-ISO zero requests toward the hosted backend", not hosted, hosted[:3])
        await browser.close()
    good = sum(1 for _, o, _ in RESULTS if o)
    print(f"SUMMARY {good}/{len(RESULTS)} passed"); print("NOT_TESTED/FINDINGS:", NOT_TESTED)
    (_HERE / "iso_phase5.results.txt").write_text("\n".join(f"{'PASS' if o else 'FAIL'} {n} | {d}" for n, o, d in RESULTS)
        + f"\nSUMMARY {good}/{len(RESULTS)}\n" + "\n".join("NOTE " + x for x in NOT_TESTED) + "\n")
    sys.exit(0 if good == len(RESULTS) else 1)

asyncio.run(main())
