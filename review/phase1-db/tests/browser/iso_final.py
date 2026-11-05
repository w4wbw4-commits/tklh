"""Phase 1 FINAL isolated browser tests: wizard autosave (Task 1), hourly manual bookings in the real
partner calendar UI (Task 3), admin catalog mapping UI (Task 4). Reuses the fail-closed isolation gate,
request guard and fake sessions of iso_ui.py (only 127.0.0.1:8091 / :54400 reachable; synthetic DB).
Run after harness/browser/reset_db.sh: python3 review/phase1-db/tests/browser/iso_final.py
"""
import asyncio, json, re, sys, time
from pathlib import Path
_HERE = Path(__file__).resolve().parent
__file__ = str(_HERE / "iso_ui.py")
exec(open(_HERE / "iso_ui.py").read().split("async def main():")[0])   # gate + helpers (runs the gate now)
SESS["partner_hourly"] = requests.get(f"{GW}/__iso/session/partner_hourly", timeout=5).json()
HOURLY = "00000000-0000-0000-0000-0000000000a7"
CUST1 = "00000000-0000-0000-0000-0000000000c1"
H_DAY, L_DAY = "2030-04-10", "2030-04-12"
SESSION_KEY = "sb-127-auth-token"

def slots(day): return sql(f"select coalesce(manual_slots::text,'null') from vendor_availability where vendor_id='{HOURLY}' and date='{day}'")
def inv(num): return sql(f"select coalesce(string_agg(status::text, ','),'missing') from vendor_invoices where invoice_number='{num}'")
def counts(): return sql("select (select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from partner_activity_log)")

async def open_day(pg, day):
    await pg.goto(f"{APP}/partner/calendar?date={day}")
    d = pg.get_by_role("dialog"); await expect(d).to_be_visible(timeout=25000); return d

async def add_first(pg, day, a, b, name):
    d = await open_day(pg, day)
    await d.get_by_role("button", name="مؤكد").click(); await d.get_by_role("button", name="التالي").click()
    await d.get_by_label("اسم العميل").fill(name); await d.get_by_label("الجوال").fill("+966500000778")
    await d.get_by_label("وقت البداية").fill(a); await d.get_by_label("وقت الانتهاء").fill(b)
    await d.get_by_label("السعر").fill("400"); await d.get_by_role("button", name="التالي").click()
    await d.get_by_role("button", name="حفظ الحدث").click()

async def add_more(pg, day, a, b, name):
    d = await open_day(pg, day)
    await expect(d.get_by_label("وقت البداية")).to_be_visible(timeout=15000)
    await d.get_by_label("اسم العميل").fill(name); await d.get_by_label("الجوال").fill("+966500000779")
    await d.get_by_label("السعر").fill("300")
    await d.get_by_label("وقت البداية").fill(a); await d.get_by_label("وقت الانتهاء").fill(b)
    await d.get_by_role("button", name="تحديث").click()

async def wait_db(fn, want, tries=40):
    v = fn()
    for _ in range(tries):
        if want(v): return v
        await asyncio.sleep(0.4); v = fn()
    return v

async def vcheck_time(page, vendor, day, a, b):
    await page.goto(f"{APP}/v/{vendor}")
    box = page.get_by_label("التحقق من التوفر"); await expect(box).to_be_visible(timeout=20000)
    await box.get_by_label("التاريخ").fill(day)
    await box.get_by_label("من").fill(a); await box.get_by_label("إلى").fill(b)
    await box.get_by_role("button", name="تحقق").click()
    res = box.get_by_label("نتيجة التوفر"); await expect(res).to_be_visible(timeout=15000)
    return [await li.get_attribute("data-state") for li in await res.locator("li").all()]

async def date_label(pg):
    return (await pg.get_by_role("button", name=re.compile("^التاريخ")).inner_text()).strip()

async def pick_day(pg, cell):
    await pg.get_by_role("button", name=re.compile("^التاريخ")).click()
    await pg.get_by_role("gridcell", name=cell, exact=True).first.click()

def local_draft_sync(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem('tklh_wizard_draft_v1') || 'null')")

def server_draft(uid):
    return sql(f"select version||'|'||coalesce(payload->'wizard'->>'date','')||'|'||coalesce(payload->'wizard'->>'eventType','') from customer_drafts where user_id='{uid}'")

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        probe = await signed_in(browser, "anon")
        mod = await probe.evaluate("fetch('/src/integrations/supabase/client.ts').then(r=>r.text())")
        record("F-ISO served client module has no hosted-backend reference", not any(m in mod for m in PROD_MARKERS[:2]))
        if any(m in mod for m in PROD_MARKERS[:2]): sys.exit(2)
        base_counts = counts()

        # ===================== Task 3: hourly manual bookings in the partner calendar UI =====================
        pg = await signed_in(browser, "partner_hourly")
        await add_first(pg, H_DAY, "10:00", "12:00", "عميل أ")
        s1 = await wait_db(lambda: slots(H_DAY), lambda v: v.count('"from"') == 1)
        inv_a = sql(f"select note::jsonb->'slots'->0->>'invoice_number' from vendor_availability where vendor_id='{HOURLY}' and date='{H_DAY}'")
        record("H1 UI: first hourly booking 10:00-12:00 created with its invoice", '"10:00"' in s1 and inv(inv_a) == "unpaid", (s1[:120], inv_a))
        await add_more(pg, H_DAY, "14:00", "16:00", "عميل ب")
        s2 = await wait_db(lambda: slots(H_DAY), lambda v: v.count('"from"') == 2)
        inv_b = sql(f"select x->>'invoice_number' from vendor_availability, jsonb_array_elements(note::jsonb->'slots') x where vendor_id='{HOURLY}' and date='{H_DAY}' and x->>'from'='14:00'")
        record("H2 UI: second interval 14:00-16:00 added on the same day (2 intervals, 2 invoices)", s2.count('"from"') == 2 and inv(inv_b) == "unpaid" and inv_b != inv_a, (s2[:160], inv_b))
        before_overlap = counts()
        await add_more(pg, H_DAY, "11:00", "13:00", "عميل متداخل")
        err = pg.get_by_text("هذا الوقت محجوز مسبقاً")
        await expect(err.first).to_be_visible(timeout=10000)
        await pg.screenshot(path=str(SHOTS / "final_hourly_overlap.png"))
        record("H3 UI: overlapping 11:00-13:00 rejected; intervals and invoices unchanged",
               slots(H_DAY).count('"from"') == 2 and counts() == before_overlap, (slots(H_DAY)[:100], counts()))
        cust = await signed_in(browser, "customer")
        r_busy = await vcheck_time(cust, HOURLY, H_DAY, "11:00", "12:00")
        r_free = await vcheck_time(cust, HOURLY, H_DAY, "12:00", "14:00")
        r_busy2 = await vcheck_time(cust, HOURLY, H_DAY, "15:00", "15:30")
        record("H4 customer: overlapping times unavailable, the free gap 12:00-14:00 available",
               (r_busy, r_free, r_busy2) == (["unavailable"], ["available"], ["unavailable"]), (r_busy, r_free, r_busy2))
        # cancel ONE interval through its explicit button
        SEEN.clear()
        d = await open_day(pg, H_DAY)
        acts = d.get_by_test_id("manual-entry-actions")
        await expect(acts.get_by_role("button")).to_have_count(2, timeout=10000)
        await acts.screenshot(path=str(SHOTS / "final_hourly_actions.png"))
        await acts.get_by_role("button", name=re.compile(r"إلغاء الحجز اليدوي.*10:00–12:00")).click()
        await expect(pg.get_by_text("أُلغي الحجز اليدوي")).to_be_visible(timeout=15000)
        s3 = await wait_db(lambda: slots(H_DAY), lambda v: v.count('"from"') == 1)
        sent = next((json.loads(b) for m, u, b in SEEN if u.endswith("rpc/cancel_manual_booking_entry")), {})
        record("H5 UI: cancelling 10:00-12:00 sends only that slot + its invoice", sent.get("_slot_from") == "10:00" and sent.get("_invoice_number") == inv_a, sent)
        record("H5b the 14:00-16:00 interval and its invoice stay intact", '"14:00"' in s3 and '"10:00"' not in s3 and inv(inv_b) == "unpaid", (s3[:120], inv(inv_b)))
        record("H5c the cancelled interval's invoice is kept and marked cancelled", inv(inv_a) == "cancelled", inv(inv_a))
        r_reopen = await vcheck_time(cust, HOURLY, H_DAY, "10:00", "12:00")
        r_still = await vcheck_time(cust, HOURLY, H_DAY, "14:30", "15:00")
        record("H6 customer: 10:00-12:00 available again, 14:00-16:00 still unavailable", (r_reopen, r_still) == (["available"], ["unavailable"]), (r_reopen, r_still))

        # legacy record: a slot without an end time (written by the calendar's own upsert path)
        st, body = api("partner_hourly", "POST", "vendor_availability?on_conflict=vendor_id,date", {
            "vendor_id": HOURLY, "date": L_DAY, "status": "booked",
            "note": json.dumps({"kind": "manual", "label": "قديم", "section": "both", "customer_name": "عميل قديم", "invoice_number": "LEG-1", "slots": [{"from": "18:00", "customer_name": "عميل قديم"}]})},
            prefer="resolution=merge-duplicates,return=minimal")
        sql(f"insert into vendor_invoices(vendor_id,invoice_number,subtotal,vat_amount,total,status,source) values ('{HOURLY}','LEG-1',100,15,115,'unpaid','manual')")
        record("L0 setup: legacy booking 18:00 with no end time", st in (200, 201, 204) and '"18:00"' in slots(L_DAY), (st, str(body)[:100], slots(L_DAY)[:100]))
        d = await open_day(pg, L_DAY)
        legacy_btn = d.get_by_test_id("manual-entry-actions").get_by_role("button", name=re.compile("18:00–وقت النهاية غير محدد"))
        await expect(legacy_btn).to_be_visible(timeout=10000)
        record("L1 UI shows the legacy interval with 'end time not set' as its own record", True)
        await add_more(pg, L_DAY, "19:00", "20:00", "بعد القديم")
        await expect(pg.get_by_text("هذا الوقت محجوز مسبقاً").first).to_be_visible(timeout=10000)
        record("L2 legacy open-ended interval blocks a later overlapping time (19:00-20:00 rejected)", slots(L_DAY).count('"from"') == 1, slots(L_DAY)[:100])
        await add_more(pg, L_DAY, "15:00", "17:00", "قبل القديم")
        s4 = await wait_db(lambda: slots(L_DAY), lambda v: v.count('"from"') == 2)
        record("L3 a non-overlapping earlier interval (15:00-17:00) is accepted next to the legacy one", s4.count('"from"') == 2, s4[:160])
        d = await open_day(pg, L_DAY)
        await d.get_by_test_id("manual-entry-actions").get_by_role("button", name=re.compile("18:00–وقت النهاية غير محدد")).click()
        await expect(pg.get_by_text("أُلغي الحجز اليدوي")).to_be_visible(timeout=15000)
        s5 = await wait_db(lambda: slots(L_DAY), lambda v: v.count('"from"') == 1)
        record("L4 cancelling the legacy interval removes only it; 15:00 stays", '"15:00"' in s5 and '"18:00"' not in s5, s5[:120])
        record("L5 the shared legacy invoice is not silently cancelled with one slot (kept for review)", inv("LEG-1") == "unpaid", inv("LEG-1"))
        logs = sql(f"select count(*) from partner_activity_log where vendor_id='{HOURLY}' and action='manual_booking_cancelled'")
        all_inv = sql(f"select count(*) from vendor_invoices where vendor_id='{HOURLY}'")
        record("H7 history: both cancellations logged; no invoice row deleted", logs == "2" and int(all_inv) >= 4, (logs, all_inv))

        # ===================== Task 1: wizard autosave =====================
        sql(f"delete from customer_drafts where user_id='{CUST1}'")
        bk_before = sql("select (select count(*) from bookings)||'|'||(select count(*) from customer_requests)") if sql("select to_regclass('public.customer_requests')") not in ("", None) else sql("select count(*) from bookings")
        SEEN.clear()
        g = await signed_in(browser, "anon")
        await g.goto(APP + "/planner")
        await g.get_by_role("button", name="زواج").click()
        await pick_day(g, WIZ_CELL)
        st = g.get_by_test_id("draft-status")
        await expect(st).to_have_text(re.compile("على هذا الجهاز"), timeout=10000)
        ld = await local_draft_sync(g)
        record("A1 guest: choices saved automatically on this device", ld and ld["wizard"]["eventType"] == "wedding" and ld["wizard"]["date"] == WIZ_DAY, ld and ld["wizard"].get("date"))
        lbl = await date_label(g)
        await g.reload(); await expect(g.get_by_role("button", name=re.compile("^التاريخ"))).to_be_visible(timeout=20000)
        await g.wait_for_timeout(1500)
        ld2 = await local_draft_sync(g)
        record("A2 guest: reload restores the wizard (date shown again, draft not overwritten by a blank)", await date_label(g) == lbl and ld2["wizard"]["date"] == WIZ_DAY, (lbl, await date_label(g)))
        await g.evaluate("([k, v]) => localStorage.setItem(k, v)", [SESSION_KEY, json.dumps(SESS["customer"])])
        await g.reload()
        srv = await wait_db(lambda: server_draft(CUST1), lambda v: v.startswith("1|"))
        record("A3 guest draft moved to the account after sign-in (no conflict, version 1)",
               srv == f"1|{WIZ_DAY}|wedding" and await g.get_by_role("dialog", name="لديك مسودتان مختلفتان").count() == 0, srv)
        d2 = await signed_in(browser, "customer")
        await d2.goto(APP + "/planner")
        await expect(d2.get_by_test_id("draft-status")).to_have_text(re.compile("في حسابك"), timeout=20000)
        await expect(d2.get_by_role("button", name=re.compile("^التاريخ"))).to_have_text(re.compile(re.escape(lbl.split()[-1])), timeout=10000)
        record("A4 second device restores the account draft (same date shown)", lbl.split()[-1] in await date_label(d2), await date_label(d2))
        await d2.screenshot(path=str(SHOTS / "final_draft_device2.png"))
        await pick_day(d2, "21")
        srv2 = await wait_db(lambda: server_draft(CUST1), lambda v: "|2026-11-21|" in v)
        record("A5 edits on device 2 autosave after the debounce (newer version, new date)", "|2026-11-21|wedding" in srv2 and int(srv2.split("|")[0]) >= 2, srv2)
        # device 1 is still on version 1: its next save must NOT overwrite version 2
        await pick_day(g, "22")
        conflict = g.get_by_role("dialog", name="لديك مسودتان مختلفتان")
        await expect(conflict).to_be_visible(timeout=15000)
        await g.wait_for_timeout(2000)
        record("A6 older device's save is refused: conflict shown, account keeps the newer version unchanged", server_draft(CUST1) == srv2, (srv2, server_draft(CUST1)))
        await conflict.screenshot(path=str(SHOTS / "final_draft_conflict.png"))
        await conflict.get_by_role("button", name="أكمل بمسودة الجهاز الآخر").click()
        await expect(conflict).to_be_hidden(timeout=10000)
        await g.wait_for_timeout(800)
        record("A7 choosing 'other device' shows the newer draft on device 1", (await local_draft_sync(g))["wizard"]["date"] == "2026-11-21", (await local_draft_sync(g))["wizard"]["date"])
        # package + studio configuration ride along
        pkg = json.loads(await d2.evaluate("localStorage.getItem('tklh_catalog_package_v1')"))
        pkg["state"]["selections"]["studioV2"] = {"v": 2, "marker": "STUDIO-MARK-7", "items": []}
        draft = await local_draft_sync(d2)
        draft["package"] = {"tier": pkg["tier"], "state": pkg["state"], "manual": pkg.get("manual")}
        ver = int(server_draft(CUST1).split("|")[0])
        s = api("customer", "POST", "rpc/save_customer_draft", {"_payload": draft, "_base_version": ver, "_client_updated_at": "2030-01-01T00:00:00Z"})
        d3 = await signed_in(browser, "customer")
        await d3.goto(APP + "/planner")
        await expect(d3.get_by_test_id("draft-status")).to_have_text(re.compile("في حسابك"), timeout=20000)
        await d3.wait_for_timeout(800)
        restored = await d3.evaluate("localStorage.getItem('tklh_catalog_package_v1') || ''")
        record("A8 package selections + Kosha studio design restore on another device", s[0] == 200 and "STUDIO-MARK-7" in restored, (s[0], "STUDIO-MARK-7" in restored))
        bk_after = sql("select (select count(*) from bookings)||'|'||(select count(*) from customer_requests)") if sql("select to_regclass('public.customer_requests')") not in ("", None) else sql("select count(*) from bookings")
        writes = sorted({u.split("/rest/v1/")[-1].split("?")[0] for m, u, _ in SEEN if "/rest/v1/" in u and m in ("POST", "PATCH", "DELETE")})
        record("A9 autosave created no bookings/requests; only the draft function was written", bk_before == bk_after and all(w in ("rpc/save_customer_draft", "rpc/has_role") or w.startswith("rpc/service_availability") or w.startswith("rpc/availability") for w in writes), (bk_before, bk_after, writes))

        # ===================== Task 4: admin catalog mapping UI =====================
        adm = await signed_in(browser, "admin")
        await adm.goto(APP + "/admin")
        await adm.get_by_role("button", name=re.compile("^إدارة الباقات")).first.click()
        card = adm.get_by_test_id("catalog-mapping")
        await expect(card).to_be_visible(timeout=20000)
        txt = await card.inner_text()
        record("M1 admin sees the catalog with every item unmapped (0 linked)", "مربوط: 0 من" in txt and sql("select count(*) from catalog_vendor_mappings") == "0", re.search(r"مربوط: \d+ من \d+", txt).group(0) if re.search(r"مربوط: \d+ من \d+", txt) else txt[:80])
        opts = await card.page.get_by_role("dialog").count()
        unverified_listed = None
        row1 = card.locator('[data-testid^="map-row-venue:"]').first
        key = (await row1.get_attribute("data-testid")).replace("map-row-", "")
        await row1.get_by_role("button", name="ربط").click()
        dlg = adm.get_by_role("dialog")
        vals = await dlg.get_by_label("المزوّد الموثّق").locator("option").evaluate_all("os => os.map(o => o.value).filter(Boolean)")
        record("M1b only verified, approved, active vendors are offered (unverified test vendors hidden)", sorted(vals) == sorted([HALL2, HOURLY]), vals)
        await dlg.get_by_label("المزوّد الموثّق").select_option(HALL2)
        await dlg.get_by_role("button", name="حفظ الربط").click()
        await expect(row1.get_by_text("مخزون الشريك")).to_be_visible(timeout=10000)
        record("M2 explicit link saved for exactly one item, marked partner-managed",
               sql(f"select count(*)||'|'||max(vendor_id::text)||'|'||max(managed_by) from catalog_vendor_mappings where catalog_item_id='{key}'") == f"1|{HALL2}|partner"
               and sql("select count(*) from catalog_vendor_mappings") == "1", key)
        await row1.get_by_role("button", name="إعادة تعيين").click()
        await dlg.get_by_label("المزوّد الموثّق").select_option(HOURLY)
        await dlg.get_by_label("نوع العنصر").select_option("platform")
        await dlg.get_by_label(re.compile("^السبب")).fill("تغيير المزود")
        await dlg.get_by_role("button", name="حفظ الربط").click()
        await expect(row1.get_by_text("عنصر تديره تِكله")).to_be_visible(timeout=10000)
        record("M3 reassignment keeps the previous link as closed history (2 rows, 1 active)",
               sql(f"select count(*)||'|'||count(*) filter (where unlinked_at is null) from catalog_vendor_mappings where catalog_item_id='{key}'") == "2|1")
        await row1.get_by_role("button", name="فك الربط").click()
        await dlg.get_by_label(re.compile("^السبب")).fill("انتهى التعاقد")
        await dlg.get_by_role("button", name="فك الربط").click()
        await expect(row1.get_by_text("غير مربوط — بانتظار تأكيد المنسق")).to_be_visible(timeout=10000)
        await card.screenshot(path=str(SHOTS / "final_admin_mapping.png"))
        record("M4 unlink returns the item to pending; history rows kept",
               sql(f"select count(*)||'|'||count(*) filter (where unlinked_at is null) from catalog_vendor_mappings where catalog_item_id='{key}'") == "2|0")
        st_, rows_ = api("partner", "GET", "catalog_vendor_mappings?select=id")
        record("M5 partner cannot read mapping history", st_ == 200 and rows_ == [], (st_, rows_))
        st_, out_ = api("partner", "POST", "rpc/admin_link_catalog_item", {"_catalog_item_id": key, "_vendor_id": HALL})
        record("M6 partner cannot create a mapping", st_ >= 400 and "not_authorized" in json.dumps(out_), (st_, str(out_)[:80]))

        hosted = [u for u in BLOCKED if any(m in u for m in PROD_MARKERS)]
        record("F-ISO-7 zero requests toward the hosted backend", not hosted, hosted[:3])
        print("blocked (non-hosted) hosts:", sorted({re.sub(r"^(https?://[^/]+).*", r"\1", u) for u in BLOCKED})[:5])
        await browser.close()
    ok = sum(1 for _, o, _ in RESULTS if o)
    print(f"SUMMARY {ok}/{len(RESULTS)} passed")
    (_HERE / "iso_final.results.txt").write_text("\n".join(f"{'PASS' if o else 'FAIL'} {n} | {d}" for n, o, d in RESULTS) + f"\nSUMMARY {ok}/{len(RESULTS)}\n")
    sys.exit(0 if ok == len(RESULTS) else 1)

asyncio.run(main())
