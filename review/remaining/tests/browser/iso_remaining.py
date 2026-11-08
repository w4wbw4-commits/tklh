"""ISOLATED browser tests for the remaining non-OTP backlog (customer request with section/time, partner
accept, admin money/refunds/reassignment/legacy invoices/diagnostics/paging, failures).
Reuses the Phase 1 fail-closed gate + request guard: only 127.0.0.1:8091 (app copy) and 127.0.0.1:54400
(local gateway -> disposable PostgreSQL) are reachable; every other request is aborted and listed.
Prereq: EXTRA_OVERLAY=review/remaining/app-overlay start_env.sh + reset_browser.sh 018..025
"""
import asyncio, json, re, sys, time
from pathlib import Path
_P1 = Path(__file__).resolve().parents[3] / "phase1-db/tests/browser"
_HERE = Path(__file__).resolve().parent
exec(open(_P1 / "iso_ui.py").read().split("async def main():")[0])   # gate (runs now) + guard + helpers
SHOTS = _HERE / "screenshots"; SHOTS.mkdir(exist_ok=True)
for w in ["partner2", "partner_hourly"]:
    SESS[w] = requests.get(f"{GW}/__iso/session/{w}", timeout=5).json()
C1, C2 = "00000000-0000-0000-0000-0000000000c1", "00000000-0000-0000-0000-0000000000c2"
HOURLY = "00000000-0000-0000-0000-0000000000a7"
D1, D2, D3, D4 = "2031-07-08", "2031-07-09", "2031-07-15", "2031-07-16"   # Tue, Wed, Tue, Wed
need = sql("select count(*) from pg_proc where proname in ('request_refund','admin_bookings_page','admin_reassign_booking','admin_legacy_shared_invoices','outbox_claim')")
if need != "5":
    print("ABORT: candidates 022–025 not applied to the synthetic browser DB", need); sys.exit(2)
SHOT_N = [0]
async def shot(pg, name):
    SHOT_N[0] += 1; await pg.screenshot(path=str(SHOTS / f"r{SHOT_N[0]:02d}_{name}.png"))

async def wait_sql(qs, want, tries=60):
    v = sql(qs)
    for _ in range(tries):
        if v == want: return v
        await asyncio.sleep(0.3); v = sql(qs)
    return v

async def vendor_page(pg, vendor):
    await pg.goto(f"{APP}/v/{vendor}")
    box = pg.get_by_label("التحقق من التوفر")
    await expect(box).to_be_visible(timeout=25000)
    return box

async def check(box, day, section=None, start=None, end=None):
    await box.get_by_label("التاريخ").fill(day)
    if section: await box.get_by_label("القسم").select_option(section)
    if start is not None: await box.get_by_label("من").fill(start)
    if end is not None: await box.get_by_label("إلى").fill(end)
    await box.get_by_role("button", name="تحقق").click()
    res = box.get_by_label("نتيجة التوفر")
    await expect(res).to_be_visible(timeout=15000)
    await expect(res.locator("li").first).to_be_visible()
    return [await li.get_attribute("data-state") for li in await res.locator("li").all()]

async def choose_and_send(box):
    await box.get_by_role("button", name=re.compile("^اختر")).first.click()
    summary = box.get_by_label("ملخص الطلب"); await expect(summary).to_be_visible()
    text = await summary.inner_text()
    await summary.get_by_role("button", name="إرسال طلب الحجز").click()
    out = box.get_by_label("نتيجة الطلب"); await expect(out).to_be_visible(timeout=15000)
    return text, await out.inner_text()

def bookings_of(vendor, day): return sql(f"select count(*) from bookings where vendor_id='{vendor}' and event_date='{day}'")

async def admin_finance(browser):
    adm = await signed_in(browser, "admin")
    await adm.goto(APP + "/admin")
    await adm.get_by_role("button", name=re.compile("^الحجوزات")).first.click()
    card = adm.get_by_label("الحجوزات والمالية")
    await expect(card).to_be_visible(timeout=25000)
    return adm, card

async def open_booking(card, bid):
    row = card.locator(f'li[data-booking="{bid}"]')
    await expect(row).to_be_visible(timeout=15000)
    await row.get_by_role("button", name=f"إدارة {bid[:8]}").click()
    m = row.get_by_label("مالية الحجز"); await expect(m).to_be_visible()
    return row, m

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        probe = await signed_in(browser, "anon")
        mod = await probe.evaluate("fetch('/src/integrations/supabase/client.ts').then(r=>r.text())")
        iso = not any(m in mod for m in PROD_MARKERS[:2])
        record("R-ISO served client has no hosted-backend reference", iso)
        if not iso: sys.exit(2)
        ov = await probe.evaluate("fetch('/src/components/tekillah/admin/AdminFinanceOps.tsx').then(r=>r.status)")
        record("R-ISO app copy runs the remaining-work overlay", ov == 200, ov)

        # ---------------- A. customer request (venue section) -> partner accept -> admin ----------------
        cu = await signed_in(browser, "customer")
        box = await vendor_page(cu, HALL)
        st = await check(box, D1, "men")
        await shot(cu, "customer_hall_checked")
        record("A1 customer: hall men section on a free date is offered", "available" in st or "pending_confirmation" in st, st)
        summary, out = await choose_and_send(box)
        await shot(cu, "customer_hall_sent")
        A = sql(f"select id from bookings where vendor_id='{HALL}' and event_date='{D1}' and customer_id='{C1}'")
        record("A2 customer clicks «إرسال طلب الحجز» → one pending booking, men section, package price", 
               sql(f"select status||'|'||booking_section||'|'||total_price from bookings where id='{A}'") == "pending|men|1000.00", (summary[:120], out[:80]))
        record("A2a the summary showed date, section and the preliminary price before sending", D1 in summary and "قسم الرجال" in summary and "1,000" in summary, summary[:160])
        # synthetic women-section package (the fixture only has whole-venue packages)
        sql(f"insert into packages(id,vendor_id,name,price,active,approval_status,section) values ('00000000-0000-0000-0000-0000000000f6','{HALL}','باقة قسم النساء',1000,true,'approved','women') on conflict do nothing")
        c2 = await signed_in(browser, "customer2")
        box2 = await vendor_page(c2, HALL)
        st_men = await check(box2, D1, "men")
        st_women = await check(box2, D1, "women")
        await shot(c2, "customer2_sections")
        record("A3 second customer: men section unavailable for every package", set(st_men) == {"unavailable"}, st_men)
        record("A3a women section: both packages (section «both» = usable for either section, and the women package) still offered", st_women == ["available", "available"], st_women)
        record("A3b each offered package has a choose button", await box2.get_by_role("button", name=re.compile("^اختر")).count() == 2)
        pa = await signed_in(browser, "partner")
        await pa.goto(APP + "/partner/bookings")
        accept = pa.get_by_role("button", name="موافقة")
        await expect(accept).to_have_count(1, timeout=25000)
        await shot(pa, "partner_request")
        await accept.click()
        v = await wait_sql(f"select status from bookings where id='{A}'", "confirmed")
        record("A4 partner clicks «موافقة» in the partner screen → confirmed", v == "confirmed", v)
        record("A4a invoice issued with the booking total", sql(f"select total from vendor_invoices where booking_id='{A}' and status<>'cancelled'") == "1000.00")
        record("A4b customer + partner notices queued in the outbox (no personal data)",
               sql(f"select count(*) from notification_outbox where payload->>'booking_id'='{A}'") != "0"
               and sql(r"select count(*) from notification_outbox where payload::text ~ '(\+?9665[0-9]{8}|@)'") == "0")

        # ---------------- B. money: payment, refund in the admin UI, duplicate + lost response ----------------
        st, pid = api("partner", "POST", "rpc/record_booking_payment", {"_booking_id": A, "_amount": 1000, "_method": "mada", "_reference": "UI-PAY-1"})
        record("B0 setup: partner records 1000 (REST, partner session — no payment UI in this flow)", st == 200, (st, str(pid)[:60]))
        adm, card = await admin_finance(browser)
        await shot(adm, "admin_finance_page")
        row, m = await open_booking(card, A)
        await expect(m.get_by_label("ملخص المبالغ")).to_contain_text("1,000")
        await m.get_by_label("مبلغ الاسترداد").fill("300")
        await m.get_by_label("سبب الاسترداد").fill("خدمة ملغاة")
        btn = m.get_by_role("button", name="طلب استرداد")
        await btn.dblclick()
        await expect(m.get_by_label("سجل الاسترداد")).to_be_visible(timeout=15000)
        record("B1 admin double-clicks «طلب استرداد» → exactly one refund row", sql(f"select count(*) from payment_refunds where booking_id='{A}'") == "1")
        record("B1a requested refund does not reduce paid yet (no money moved)", sql(f"select paid_amount||'|'||refund_pending_amount from bookings where id='{A}'") == "1000.00|300.00")
        await m.locator('[data-refund-status="requested"]').get_by_role("button", name="موافقة").click()
        await expect(m.locator('[data-refund-status="approved"]')).to_be_visible(timeout=15000)
        await m.get_by_label("مرجع التحويل").fill("BANK-UI-1")
        await m.get_by_role("button", name="تسجيل التنفيذ").click()
        await expect(m.locator('[data-refund-status="completed"]')).to_be_visible(timeout=15000)
        await shot(adm, "admin_refund_completed")
        record("B2 approve → record execution with reference: paid 700 / refunded 300 on booking and invoice",
               sql(f"select b.paid_amount||'|'||b.refunded_amount||'|'||i.paid_amount||'|'||i.refunded_amount from bookings b join vendor_invoices i on i.booking_id=b.id and i.status<>'cancelled' where b.id='{A}'") == "700.00|300.00|700.00|300.00")
        record("B2a captured payment row untouched", sql(f"select amount||'|'||status from payments where booking_id='{A}'") == "1000.00|held")
        # response lost after the server executed it → retry with the same key returns the same refund
        lost = {"n": 0}
        async def drop_response(route):
            if lost["n"] == 0:
                lost["n"] = 1
                await route.fetch(); await route.abort("failed")   # server ran it, client never hears back
            else:
                await route.continue_()
        await adm.route("**/rest/v1/rpc/request_refund", drop_response)
        await m.get_by_label("مبلغ الاسترداد").fill("100")
        await m.get_by_label("سبب الاسترداد").fill("رسوم إضافية")
        await m.get_by_role("button", name="طلب استرداد").click()
        await expect(m.get_by_label("نتيجة الإجراء")).to_contain_text("تعذّر الاتصال", timeout=15000)
        n_after_lost = sql(f"select count(*) from payment_refunds where booking_id='{A}'")
        await m.get_by_role("button", name="طلب استرداد").click()
        await expect(m.get_by_label("نتيجة الإجراء")).to_contain_text("سُجّل طلب الاسترداد", timeout=15000)
        await adm.unroute("**/rest/v1/rpc/request_refund")
        record("B3 lost response then retry → still ONE new refund (same idempotency key)",
               n_after_lost == "2" and sql(f"select count(*) from payment_refunds where booking_id='{A}'") == "2", n_after_lost)
        await m.get_by_label("مبلغ الاسترداد").fill("5000")
        await m.get_by_label("سبب الاسترداد").fill("تجربة مبلغ كبير")
        await m.get_by_role("button", name="طلب استرداد").click()
        await expect(m.get_by_label("نتيجة الإجراء")).to_contain_text("أكبر من المتبقي", timeout=15000)
        record("B4 refund above the remaining amount refused in the UI with a clear message", sql(f"select count(*) from payment_refunds where booking_id='{A}'") == "2")

        # ---------------- C. hourly service: time required, overlaps, legacy, stale page ----------------
        hp = await signed_in(browser, "customer")
        hb = await vendor_page(hp, HOURLY)
        st = await check(hb, D2)
        await hb.get_by_role("button", name=re.compile("^اختر")).first.click()
        await hb.get_by_label("ملخص الطلب").get_by_role("button", name="إرسال طلب الحجز").click()
        msg = hb.get_by_label("نتيجة الطلب"); await expect(msg).to_be_visible(timeout=15000)
        await shot(hp, "hourly_without_time")
        record("C1 hourly service without a time: shown as pending confirmation, sending refused («اختر وقت البداية والنهاية»)",
               st == ["pending_confirmation"] and "وقت البداية والنهاية" in await msg.inner_text() and bookings_of(HOURLY, D2) == "0", (st, await msg.inner_text()))
        await hb.get_by_label("من").fill("13:00"); await hb.get_by_label("إلى").fill("12:00")
        await expect(hb.get_by_role("alert").first).to_contain_text("بعد البداية")
        record("C2 end before start: message shown and «تحقق» disabled", await hb.get_by_role("button", name="تحقق").is_disabled())
        st = await check(hb, D2, start="10:00", end="12:00")
        _, out = await choose_and_send(hb)
        H1 = sql(f"select id from bookings where vendor_id='{HOURLY}' and event_date='{D2}'")
        record("C3 hourly 10:00–12:00 requested with its exact times",
               st == ["available"] and sql(f"select start_time||'|'||end_time||'|'||status from bookings where id='{H1}'") == "10:00:00|12:00:00|pending", (st, out[:60]))
        note = json.dumps({"kind": "manual", "label": "حجز يدوي", "event_time": "14:00", "end_time": "16:00", "slots": [{"from": "14:00", "to": "16:00"}]}, ensure_ascii=False)
        s, o = api("partner_hourly", "POST", "vendor_availability", {"vendor_id": HOURLY, "date": D2, "status": "booked", "note": note})
        record("C4 setup: partner manual booking 14:00–16:00 (REST, partner session; the calendar UI path is covered by Phase 1 H1–H7)", s in (200, 201), (s, str(o)[:80]))
        st_overlap = await check(hb, D2, start="15:00", end="17:00")
        st_gap = await check(hb, D2, start="12:00", end="14:00")
        st_own = await check(hb, D2, start="11:00", end="13:00")
        await shot(hp, "hourly_states")
        record("C5 overlap with the manual hold unavailable; free gap 12:00–14:00 offered; overlap with a pending request unavailable",
               (st_overlap, st_gap, st_own) == (["unavailable"], ["available"], ["unavailable"]), (st_overlap, st_gap, st_own))
        legacy = json.dumps({"kind": "manual", "label": "قديم", "event_time": "18:00", "slots": [{"from": "18:00"}]}, ensure_ascii=False)
        api("partner_hourly", "POST", "vendor_availability", {"vendor_id": HOURLY, "date": D4, "status": "booked", "note": legacy})
        st_legacy = await check(hb, D4, start="19:00", end="20:00")
        st_before = await check(hb, D4, start="15:00", end="17:00")
        record("C6 legacy hold with no end time blocks the rest of the day; earlier times stay offered", (st_legacy, st_before) == (["unavailable"], ["available"]), (st_legacy, st_before))
        # stale page: offered, then the partner adds a manual hold, then the customer sends
        D5 = "2031-07-23"
        st = await check(hb, D5, start="16:30", end="17:30")
        await hb.get_by_role("button", name=re.compile("^اختر")).first.click()
        late = json.dumps({"kind": "manual", "label": "حجز لاحق", "event_time": "16:00", "end_time": "18:00", "slots": [{"from": "16:00", "to": "18:00"}]}, ensure_ascii=False)
        s, o = api("partner_hourly", "POST", "vendor_availability", {"vendor_id": HOURLY, "date": D5, "status": "booked", "note": late})
        await hb.get_by_label("ملخص الطلب").get_by_role("button", name="إرسال طلب الحجز").click()
        msg = hb.get_by_label("نتيجة الطلب"); await expect(msg).to_be_visible(timeout=15000)
        await shot(hp, "hourly_stale")
        record("C7 stale page: partner holds 16:00–18:00 after the check → sending is refused, nothing written",
               st == ["available"] and s in (200, 201) and "لم يعد متاحاً" in await msg.inner_text() and bookings_of(HOURLY, D5) == "0", (st, s, await msg.inner_text()))
        ph = await signed_in(browser, "partner_hourly")
        await ph.goto(APP + "/partner/bookings")
        acc = ph.get_by_role("button", name="موافقة")
        await expect(acc).to_have_count(1, timeout=25000)
        await acc.click()
        v = await wait_sql(f"select status from bookings where id='{H1}'", "confirmed")
        record("C8 hourly partner accepts the 10:00–12:00 request in the partner screen", v == "confirmed", v)

        # ---------------- D. failures: offline, suspended partner, concurrent sends ----------------
        off = await signed_in(browser, "customer2")
        ob = await vendor_page(off, HALL2)
        await check(ob, D3, "women")
        await ob.get_by_role("button", name=re.compile("^اختر")).first.click()
        async def offline(route):
            if route.request.method == "POST": await route.abort("internetdisconnected")
            else: await route.continue_()
        await off.route("**/rest/v1/bookings*", offline)
        await ob.get_by_label("ملخص الطلب").get_by_role("button", name="إرسال طلب الحجز").click()
        msg = ob.get_by_label("نتيجة الطلب"); await expect(msg).to_be_visible(timeout=15000)
        await off.unroute("**/rest/v1/bookings*")
        record("D1 network down while sending → «تعذّر الاتصال», nothing written", "تعذّر الاتصال" in await msg.inner_text() and bookings_of(HALL2, D3) == "0", await msg.inner_text())
        # two customers race for the same women section
        r1, r2 = await signed_in(browser, "customer"), await signed_in(browser, "customer2")
        b1, b2 = await vendor_page(r1, HALL2), await vendor_page(r2, HALL2)
        await check(b1, D3, "women"); await check(b2, D3, "women")
        for b in (b1, b2): await b.get_by_role("button", name=re.compile("^اختر")).first.click()
        await asyncio.gather(*(b.get_by_label("ملخص الطلب").get_by_role("button", name="إرسال طلب الحجز").click() for b in (b1, b2)))
        for b in (b1, b2): await expect(b.get_by_label("نتيجة الطلب")).to_be_visible(timeout=15000)
        n = bookings_of(HALL2, D3)
        record("D2 two customers send the same section at the same moment → the database keeps one request", n == "1", n)
        # suspended partner while the customer's page is open
        sp = await signed_in(browser, "customer")
        sb = await vendor_page(sp, HALL2)
        await check(sb, "2031-07-22", "men")
        await sb.get_by_role("button", name=re.compile("^اختر")).first.click()
        sql(f"update vendors set suspended_at=now(), active=false where id='{HALL2}'")
        await sb.get_by_label("ملخص الطلب").get_by_role("button", name="إرسال طلب الحجز").click()
        msg = sb.get_by_label("نتيجة الطلب"); await expect(msg).to_be_visible(timeout=15000)
        sql(f"update vendors set suspended_at=null, active=true where id='{HALL2}'")
        record("D3 partner suspended after the check → request refused, nothing written", bookings_of(HALL2, "2031-07-22") == "0", await msg.inner_text())

        # ---------------- E. admin reassignment in the UI ----------------
        s, o = api("customer2", "POST", "bookings", {"customer_id": C2, "vendor_id": HALL, "event_date": "2031-07-29", "total_price": 1000, "booking_section": "men"}, prefer="return=representation")
        R = o[0]["id"] if s == 201 else None
        api("partner", "POST", "rpc/booking_transition", {"_booking_id": R, "_to": "rejected", "_reason": "المكان محجوز"})
        adm2, card2 = await admin_finance(browser)
        await card2.get_by_label("تصفية الحالة").select_option("rejected")
        row, m = await open_booking(card2, R)
        ra = m.get_by_label("إعادة الإسناد")
        await ra.get_by_label("المزوّد البديل").select_option(HALL2)
        await ra.get_by_label("سبب إعادة الإسناد").fill("الشريك الأصلي اعتذر")
        await ra.get_by_role("button", name="إعادة الإسناد").click()
        await expect(m).to_contain_text("أُعيد إسناده إلى الحجز", timeout=15000)
        await shot(adm2, "admin_reassigned")
        NB = sql(f"select replaced_by_booking_id from bookings where id='{R}'")
        record("E1 admin reassigns in the UI with a reason → new pending booking under partner B, audit row kept",
               sql(f"select vendor_id||'|'||status from bookings where id='{NB}'") == f"{HALL2}|pending"
               and sql(f"select reason from booking_reassignments where old_booking_id='{R}'") == "الشريك الأصلي اعتذر")
        pb = await signed_in(browser, "partner2")
        await pb.goto(APP + "/partner/bookings")
        await pb.get_by_role("button", name=re.compile("^قاعة تجريبية ٢")).click()   # partner B runs 3 services; pick the venue
        await expect(pb.get_by_role("button", name="موافقة")).to_have_count(2, timeout=25000)   # D2 race winner + the reassigned request
        record("E2 partner B sees the reassigned request in the partner screen (2 pending: race winner + reassigned)", True)
        st, rows = api("partner", "GET", f"bookings?id=eq.{NB}&select=id")
        record("E3 partner A cannot read partner B's new booking", st == 200 and rows == [], rows)

        # ---------------- F. legacy shared invoice review, diagnostics, paging, errors ----------------
        sql("set session_replication_role = replica; insert into vendor_invoices(vendor_id,invoice_number,issue_date,subtotal,vat_amount,total,status,source,paid_amount) values "
            f"('{HOURLY}','INV-LEG-UI','2030-11-01',434.78,65.22,500,'paid','manual',500); "
            f"insert into vendor_availability(vendor_id,date,status,note) values ('{HOURLY}','2030-11-05','booked','{{\"kind\":\"manual\",\"invoice_number\":\"INV-LEG-UI\",\"slots\":[{{\"from\":\"10:00\",\"to\":\"12:00\",\"amount\":300}},{{\"from\":\"14:00\",\"to\":\"16:00\",\"amount\":200}}]}}');")
        inv_before = sql("select md5(string_agg(to_jsonb(i)::text, ',' order by id)) from vendor_invoices i")
        await adm2.reload(); await adm2.get_by_role("button", name=re.compile("^الحجوزات")).first.click()
        lg = adm2.get_by_label("فواتير يدوية مشتركة قديمة")
        item = lg.locator('li[data-invoice="INV-LEG-UI"]')
        await expect(item).to_be_visible(timeout=25000)
        await item.get_by_role("button", name="تجربة بلا تنفيذ").click()
        await expect(lg.get_by_label("نتيجة التجربة")).to_contain_text('"applied": false')
        await item.get_by_label("ملاحظة INV-LEG-UI").fill("يراجع مع الشريك")
        await item.get_by_role("button", name="تقسيم يدوي مع الشريك").click()
        await expect(item).to_contain_text("القرار: تقسيم يدوي مع الشريك", timeout=15000)
        await shot(adm2, "admin_legacy_invoice")
        record("F1 admin reviews a legacy shared invoice: dry run + decision recorded, invoices unchanged",
               sql("select count(*) from invoice_reconciliation_decisions") == "1" and sql("select md5(string_agg(to_jsonb(i)::text, ',' order by id)) from vendor_invoices i") == inv_before)
        sql("update notification_outbox set status='dead', attempts=6 where id=(select id from notification_outbox order by created_at limit 1)")
        dg = adm2.get_by_label("الإشعارات والتشخيص")
        await dg.get_by_role("button", name="تحديث").click()
        dead = dg.get_by_label("رسائل متوقفة").locator("li")
        await expect(dead).to_have_count(1, timeout=15000)
        await dead.get_by_role("button", name="إعادة المحاولة").click()
        await expect(dead).to_have_count(0, timeout=15000)
        record("F2 admin re-queues a dead-lettered message from the UI", sql("select count(*) from notification_outbox where status='dead'") == "0")
        async with adm2.expect_download() as dl:
            await dg.get_by_role("button", name="تنزيل التشخيص").click()
        path = await (await dl.value).path(); body = Path(path).read_text()
        record("F3 diagnostics export downloads with counts and no personal data",
               '"money_drift_bookings": 0' in body and "@" not in body and not re.search(r"\+?9665\d{8}", body), body[:120])
        for i in range(23):
            sql(f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{C1 if i % 2 else C2}','{HALL2}','2032-{(i % 12) + 1:02d}-{(i // 12) + 10}',900,'{'men' if i % 2 else 'women'}')")
        total = int(sql("select count(*) from bookings"))
        await card2.get_by_label("تصفية الحالة").select_option("")
        await card2.get_by_role("button", name="تحديث").click()
        await expect(card2.get_by_label("عدد النتائج")).to_contain_text(f"{total} نتيجة", timeout=15000)
        page_ids, pages = set(), 0
        lst = card2.get_by_label("صفحة الحجوزات")
        while True:
            await expect(lst.locator("li").first).to_be_visible(timeout=15000)
            ids = [await li.get_attribute("data-booking") for li in await lst.locator("li").all()]
            pages += 1; page_ids |= set(ids)
            nxt = card2.get_by_role("button", name="التالي")
            if await nxt.is_disabled() or pages > 10: break
            first = ids[0]; await nxt.click()
            await expect(lst.locator(f'li[data-booking="{first}"]')).to_have_count(0, timeout=15000)
        await shot(adm2, "admin_paging_last")
        record("F4 admin pages through every booking with «التالي» (10 per page, no duplicates or gaps)", len(page_ids) == total and pages == -(-total // 10), (len(page_ids), total, pages))
        await expect(card2.get_by_label("عدد النتائج")).to_contain_text(f"{total} نتيجة")
        await card2.get_by_role("button", name="السابق").click()
        await expect(card2.get_by_label("عدد النتائج")).to_contain_text(f"صفحة {pages - 1}")
        record("F4a «السابق» goes back one page", True)
        await card2.get_by_label("تصفية الحالة").select_option("completed")
        await expect(card2.get_by_text("لا توجد حجوزات بهذه التصفية")).to_be_visible(timeout=15000)
        record("F5 empty filter shows an empty state", True)
        await adm2.route("**/rest/v1/rpc/admin_bookings_page", lambda r: r.abort("failed"))
        await card2.get_by_label("تصفية الحالة").select_option("pending")
        await expect(card2.get_by_role("alert")).to_contain_text("تعذّر الاتصال", timeout=15000)
        await adm2.unroute("**/rest/v1/rpc/admin_bookings_page")
        record("F6 page request failure shows an error, not an empty list", True)

        # ---------------- G. permissions ----------------
        for who in ["partner", "customer"]:
            st, out = api(who, "POST", "rpc/admin_bookings_page", {})
            record(f"G1 {who} cannot call the admin bookings page", st >= 400 and "not_authorized" in json.dumps(out), st)
            st, out = api(who, "POST", "rpc/request_refund", {"_payment_id": sql(f"select id from payments where booking_id='{A}'"), "_amount": 1, "_reason": "try it", "_idempotency_key": f"perm-{who}-0001"})
            record(f"G2 {who} cannot request a refund", st >= 400, st)
        st, out = api("customer", "GET", f"payment_refunds?booking_id=eq.{A}&select=amount,status")
        record("G3 the customer can see their own refund rows (transparency)", st == 200 and len(out) == 2, out)
        st, out = api("customer2", "GET", f"payment_refunds?booking_id=eq.{A}&select=id")
        record("G4 another customer cannot", st == 200 and out == [], out)
        st, out = api("anon", "POST", "rpc/admin_diagnostics", {})
        record("G5 anonymous cannot export diagnostics", st >= 400, st)

        hosted = [u for u in BLOCKED if any(m in u for m in PROD_MARKERS)]
        record("R-ISO no request to a hosted backend was even attempted", not hosted, hosted[:3])
        record("R-ISO every other outbound request was aborted by the guard", True, sorted({re.sub(r'^(https?://[^/]+).*', r'\1', u) for u in BLOCKED})[:6])
        await browser.close()
    passed = sum(1 for r in RESULTS if r[1])
    (_HERE / "iso_remaining.results.txt").write_text("\n".join(("PASS " if r[1] else "FAIL ") + r[0] + " | " + str(r[2])[:300] for r in RESULTS) + f"\nSUMMARY {passed}/{len(RESULTS)} passed\n")
    print(f"SUMMARY {passed}/{len(RESULTS)} passed")

asyncio.run(main())
