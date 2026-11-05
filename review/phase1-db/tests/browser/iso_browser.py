"""Phase 1 ISOLATED browser test. Talks ONLY to the app copy on 127.0.0.1:8091 and the gateway on
127.0.0.1:54400 (local PostgREST -> disposable PostgreSQL 127.0.0.1:54331/browser, synthetic rows).
Every browser request to any other host is aborted and recorded; a request toward the hosted backend
fails the isolation gate. Run: python3 review/phase1-db/tests/browser/iso_browser.py
"""
import asyncio, json, os, re, subprocess, time
from pathlib import Path
import requests
from playwright.async_api import async_playwright, expect

APP, GW = "http://127.0.0.1:8091", "http://127.0.0.1:54400"
SHOTS = Path("/tmp/browser/iso/shots"); SHOTS.mkdir(parents=True, exist_ok=True)
DAY, DAY2 = "2030-03-12", "2030-03-13"
HALL, PHOTO, DECOR, HALL2 = ("00000000-0000-0000-0000-0000000000a" + x for x in "1236")
PKG_PHOTO, PKG_HALL2 = "00000000-0000-0000-0000-0000000000f2", "00000000-0000-0000-0000-0000000000f5"
PROD_REF = "tircyaekosvrhzzegrbf"
for k in ["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE", "SUPABASE_DB_URL", "DATABASE_URL"]:
    os.environ.pop(k, None)

RESULTS = []
def record(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail)); print("PASS" if ok else "FAIL", name, "|", str(detail)[:200], flush=True)

def sql(q):
    r = subprocess.run(["psql", "-XAtq", "postgres://review@127.0.0.1:54331/browser?sslmode=disable", "-c", q], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else "ERR " + r.stderr.strip()

SESS = {w: requests.get(f"{GW}/__iso/session/{w}", timeout=5).json() for w in ["customer", "customer2", "partner", "admin"]}
ANON = re.search(r"VITE_SUPABASE_PUBLISHABLE_KEY=(.+)", Path("/tmp/tklh-isolated/app/.env").read_text()).group(1).strip()
def api(who, method, path, body=None, prefer=None):
    h = {"apikey": ANON, "Authorization": f"Bearer {SESS[who]['access_token'] if who != 'anon' else ANON}", "Content-Type": "application/json"}
    if prefer: h["Prefer"] = prefer
    r = requests.request(method, f"{GW}/rest/v1/{path}", headers=h, data=json.dumps(body) if body is not None else None, timeout=10)
    return r.status_code, (r.json() if r.text and r.headers.get("content-type", "").startswith("application/json") else r.text)

def manual_hold(vendor, day, status, men=None, women=None, meta=None):
    """Same request the partner calendar sends (availabilityService.block upsert)."""
    return api("partner", "POST", "vendor_availability?on_conflict=vendor_id,date",
               {"vendor_id": vendor, "date": day, "status": status, "men_status": men, "women_status": women, "note": json.dumps(meta or {})},
               prefer="resolution=merge-duplicates,return=minimal")

BLOCKED = []
async def guard(route):
    u = route.request.url
    if u.startswith(APP) or u.startswith(GW) or u.startswith("data:") or u.startswith("blob:"):
        await route.continue_()
    else:
        BLOCKED.append(u); await route.abort()

CTX = {}
async def signed_in(browser, who):
    # one browser context per person, so sessions never overwrite each other
    ctx = await browser.new_context(viewport={"width": 1280, "height": 1800})
    await ctx.route("**/*", guard); CTX[who] = ctx
    page = await ctx.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    await page.goto(APP + "/robots.txt")
    await page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["sb-127-auth-token", json.dumps(SESS[who])])
    return page

async def vendor_check(page, vendor, day, section=None, start=None, end=None):
    await page.goto(f"{APP}/v/{vendor}")
    box = page.get_by_label("التحقق من التوفر")
    await expect(box).to_be_visible(timeout=20000)
    await box.get_by_label("التاريخ").fill(day)
    if section: await box.get_by_label("القسم").select_option(section)
    if start: await box.get_by_label("من").fill(start)
    if end: await box.get_by_label("إلى").fill(end)
    await box.get_by_role("button", name="تحقق").click()
    res = box.get_by_label("نتيجة التوفر")
    await expect(res).to_be_visible(timeout=15000)
    return [await li.get_attribute("data-state") for li in await res.locator("li").all()]

async def admin_rows(page, tag):
    await page.goto(APP + "/admin")
    await page.get_by_role("button", name=re.compile("^الحجوزات")).first.click()
    table = page.get_by_label("الحجوزات التشغيلية")
    await expect(table).to_be_visible(timeout=20000)
    await page.get_by_label("سجل الحجوزات التشغيلي").screenshot(path=str(SHOTS / f"admin_{tag}.png"))
    out = []
    for tr in await table.locator("tbody tr").all():
        out.append((await tr.get_attribute("data-kind"), await tr.get_attribute("data-vendor"), (await tr.inner_text()).replace("\n", " | ")))
    return out

async def main():
    # ---------- isolation gate ----------
    h = requests.get(f"{GW}/__iso/health", timeout=5).json()
    record("ISO-1 gateway reports local DB only", h.get("db") == "127.0.0.1:54331/browser", h)
    env = Path("/tmp/tklh-isolated/app/.env").read_text()
    record("ISO-2 app copy points at local gateway, not hosted backend", "127.0.0.1:54400" in env and PROD_REF not in env, "env checked")
    record("ISO-3 live project src untouched (overlay only in copy)", "availability_for_dates_v2" not in Path("/dev-server/src/components/tekillah/PlanningWizard.tsx").read_text() and "scoped" not in Path("/dev-server/src/pages/VendorPublicPage.tsx").read_text(), "")
    record("ISO-4 test DB holds only synthetic accounts", sql("select count(*) from auth.users where email not like '%@test.invalid'") == "0", sql("select count(*) from auth.users"))

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        ctx = await browser.new_context(viewport={"width": 1280, "height": 1800})
        await ctx.route("**/*", guard)
        probe = await ctx.new_page()
        await probe.goto(APP + "/")
        mod = await probe.evaluate("fetch('/src/integrations/supabase/client.ts').then(r=>r.text())")
        record("ISO-5 served client module has no hosted-backend reference", PROD_REF not in mod and "supabase.co" not in mod, "")
        await probe.close()

        cust = await signed_in(browser, "customer")
        part_free = await vendor_check(cust, HALL, DAY, "men")
        record("BASE hall men free before partner booking", part_free == ["available"], part_free)

        # 1. partner manual booking: hall MEN section + photo 18:00-20:00 ; closure: hall women on DAY2
        s1 = manual_hold(HALL, DAY, "booked", men="booked", meta={"kind": "manual", "label": "حجز يدوي", "customer_name": "ضيف يدوي تجريبي", "customer_phone": "+966500000999", "amount": 4000, "section": "men"})
        s2 = manual_hold(PHOTO, DAY, "booked", meta={"kind": "manual", "label": "حجز يدوي", "customer_name": "عميل تصوير تجريبي", "event_time": "18:00", "end_time": "20:00", "slots": [{"from": "18:00", "to": "20:00", "customer_name": "عميل تصوير تجريبي", "amount": 900}]})
        s3 = manual_hold(HALL, DAY2, "blocked", women="blocked", meta={"kind": "manual", "label": "صيانة"})
        record("T1 partner creates manual hall-men booking, photo slot, women closure", all(c[0] in (200, 201, 204) for c in (s1, s2, s3)), (s1[0], s2[0], s3[0], s1[1] if s1[0] >= 300 else ""))

        # 2-4. customer searches same date/service; conflicts excluded, independent services remain
        r_men = await vendor_check(cust, HALL, DAY, "men"); await cust.screenshot(path=str(SHOTS / "t3_hall_men.png"))
        r_women = await vendor_check(cust, HALL, DAY, "women")
        r_both = await vendor_check(cust, HALL, DAY, "both")
        record("T3 conflicting option excluded (hall men)", r_men == ["unavailable"], r_men)
        record("T4a same hall women section stays available", r_women == ["available"], r_women)
        record("T4b whole hall unavailable while men is held", r_both == ["unavailable"], r_both)
        r_h2 = await vendor_check(cust, HALL2, DAY, "men")
        record("T4c other hall stays available", r_h2 == ["available"], r_h2)
        r_ph_c = await vendor_check(cust, PHOTO, DAY, None, "18:30", "20:30")
        r_ph_f = await vendor_check(cust, PHOTO, DAY, None, "20:00", "22:00")
        r_ph_n = await vendor_check(cust, PHOTO, DAY)
        record("T3b photo overlapping 18:30-20:30 excluded", r_ph_c == ["unavailable"], r_ph_c)
        record("T4d photo 20:00-22:00 stays available", r_ph_f == ["available"], r_ph_f)
        record("T4e photo without time = pending, never available", r_ph_n == ["pending_confirmation"], r_ph_n)
        r_dec = await vendor_check(cust, DECOR, DAY)
        record("T4f same partner's decor service unaffected", r_dec == ["available"], r_dec)
        r_closed = await vendor_check(cust, HALL, DAY2, "women"); r_open = await vendor_check(cust, HALL, DAY2, "men")
        record("T4g closure hides women only on closure day", r_closed == ["unavailable"] and r_open == ["available"], (r_closed, r_open))

        # wizard with pinned provider (real vendor) shows live state once a date exists — via search params only
        await cust.goto(f"{APP}/planner?vendorId={HALL}&category=hall")
        await expect(cust.get_by_text("قاعة تجريبية").first).to_be_visible(timeout=20000)
        record("T2w planner pins the real provider (date entry step not driven)", True, "badge visible; date-dependent state NOT TESTED in UI")

        # catalog search: unmapped inventory must read as pending, never 'available'
        await cust.goto(APP + "/")
        pend = cust.locator("[data-availability=pending]")
        await cust.goto(APP + "/package/basic")
        try:
            await expect(pend.first).to_be_attached(timeout=15000)
            record("T2c TKLH package page labels availability as pending coordinator confirmation", True, await pend.first.inner_text())
        except Exception as e:
            record("T2c TKLH package page labels availability as pending coordinator confirmation", False, str(e)[:120])
        await cust.screenshot(path=str(SHOTS / "t2c_package.png"))

        # 7. admin sees manual booking with correct source; closure is not a customer booking
        adm = await signed_in(browser, "admin")
        rows = await admin_rows(adm, "after_manual")
        kinds = [(k, v) for k, v, _ in rows]
        record("T7a admin sees hall manual booking as partner manual source", ("manual_booking", HALL) in kinds, [r[2][:90] for r in rows if r[1] == HALL])
        record("T7b admin sees photo slot with its time", any(k == "manual_booking" and v == PHOTO and "18:00–20:00" in t for k, v, t in rows), "")
        record("T7c closure listed as closure, not booking", any(k == "manual_closure" and v == HALL and "2030-03-13" in t for k, v, t in rows) and not any(k == "customer_booking" for k, _, _ in rows), "")
        record("T7d manual customer details visible to admin", any("ضيف يدوي تجريبي" in t and "+966500000999" in t for _, _, t in rows), "")

        # 5-6. partner cancels the men booking -> customer availability updates
        c = api("partner", "POST", "rpc/cancel_manual_booking", {"_vendor_id": HALL, "_date": DAY, "_reason": "إلغاء تجريبي"})
        record("T5 partner cancels manual booking (RPC)", c[0] == 200, c)
        r_after = await vendor_check(cust, HALL, DAY, "men")
        record("T6 customer sees hall men available again", r_after == ["available"], r_after)
        mv = manual_hold(PHOTO, DAY, "booked", meta={"kind": "manual", "event_time": "10:00", "end_time": "12:00", "amount": 900, "slots": [{"from": "10:00", "to": "12:00", "amount": 900}]})
        r_old = await vendor_check(cust, PHOTO, DAY, None, "18:30", "20:30"); r_new = await vendor_check(cust, PHOTO, DAY, None, "10:00", "12:00")
        record("T5b partner reschedules photo slot to 10:00-12:00; customer view follows", mv[0] in (200, 201, 204) and r_old == ["available"] and r_new == ["unavailable"], (mv[0], r_old, r_new))

        # 8. customer creates a TKLH booking through the real restore path (dashboard finalises the saved plan)
        before = sql("select count(*) from bookings")
        plan = {"version": 1, "savedAt": int(time.time() * 1000), "city": "Riyadh", "eventType": "wedding", "date": DAY, "men": 50, "women": 50,
                "selected": ["hall"], "vision": "", "selectedChips": [], "budgetMode": None, "budget": 0, "allocations": {}, "enabledServices": {},
                "picks": {"hall": {"vendorId": HALL2, "packageId": PKG_HALL2, "category": "hall", "price": 900, "section": "both"}}, "packageSelection": None}
        await cust.evaluate("p => localStorage.setItem('tekillah_draft_plan', JSON.stringify(p))", plan)
        await cust.goto(APP + "/dashboard")
        await expect(cust).to_have_url(re.compile(r"/checkout/"), timeout=30000)
        after = sql("select count(*) from bookings")
        record("T8 customer TKLH booking created via saved-plan restore", int(after) == int(before) + 1, (before, after, cust.url))

        # 9. admin sees it as platform booking
        rows = await admin_rows(adm, "after_platform")
        record("T9 admin sees platform booking with customer", any(k == "customer_booking" and v == HALL2 and "عميل تجريبي" in t for k, v, t in rows), [r[2][:100] for r in rows if r[0] == "customer_booking"])
        record("T7e cancellation kept in history", any(k == "manual_history" and "إلغاء حجز يدوي" in t for k, _, t in rows), "")
        counts = {k: await adm.locator(f"[data-count={k}]").inner_text() for k in ["customer_booking", "manual_booking", "manual_closure"]}
        record("T7f per-item counts (1 platform, 1 manual slot, 1 closure)", all(counts[k].strip().endswith(n) for k, n in [("customer_booking", "1"), ("manual_booking", "1"), ("manual_closure", "1")]), counts)

        # 10. revenue from payments only
        pay = sql("select coalesce(sum(amount),0) from payments")
        manual_amt = sql("select count(*) from vendor_availability where manual_note like '%amount%'")
        record("T10 revenue source = payments (0); manual amounts not counted", pay in ("0", "0.00") and manual_amt != "0", (pay, manual_amt))

        # 11. stale draft + direct API bypass
        manual_hold(HALL, DAY, "booked", men="booked", meta={"kind": "manual", "section": "men"})
        before = sql("select count(*) from bookings"); ev_before = sql("select count(*) from events")
        stale = dict(plan, savedAt=int(time.time() * 1000), picks={"hall": {"vendorId": HALL, "packageId": None, "category": "hall", "price": 1000, "section": "men"}})
        c2 = await signed_in(browser, "customer2")
        await c2.evaluate("p => localStorage.setItem('tekillah_draft_plan', JSON.stringify(p))", stale)
        await c2.goto(APP + "/dashboard")
        await c2.wait_for_timeout(6000)
        after = sql("select count(*) from bookings")
        ev_after = sql("select count(*) from events")
        record("T11a stale draft for a now-held section creates no booking and no orphan event", after == before and ev_after == ev_before and "/checkout/" not in c2.url, (before, after, ev_before, ev_after, c2.url))
        d = api("customer2", "POST", "bookings", {"customer_id": "00000000-0000-0000-0000-0000000000c2", "vendor_id": HALL, "event_date": DAY, "total_price": 1000, "status": "pending", "booking_section": "men"})
        record("T11b direct API insert refused by server", d[0] >= 400 and "held" in json.dumps(d[1], ensure_ascii=False), d)
        d2 = api("customer2", "POST", "bookings", {"customer_id": "00000000-0000-0000-0000-0000000000c2", "vendor_id": PHOTO, "event_date": DAY, "total_price": 500, "status": "pending", "start_time": "10:30", "end_time": "11:30"})
        record("T11c direct API insert over manual photo slot refused", d2[0] >= 400, d2)
        await c2.goto(f"{APP}/v/{HALL}")
        r_dir = await vendor_check(c2, HALL, DAY, "men")
        record("T11d direct vendor URL shows held section unavailable", r_dir == ["unavailable"], r_dir)

        # 12. no private details through public availability
        a = api("anon", "POST", "rpc/availability_for_dates_v2", {"_from": DAY, "_to": DAY})
        keys = sorted({k for row in (a[1] if isinstance(a[1], list) else []) for k in row})
        text = json.dumps(a[1], ensure_ascii=False)
        record("T12a public availability returns no names/phones/amounts", a[0] == 200 and "ضيف" not in text and "+9665" not in text and "amount" not in text, keys)
        s = api("anon", "POST", "rpc/service_availability", {"_vendor_id": HALL, "_date": DAY, "_section": "men"})
        record("T12b public service check returns state/reason only", s[0] == 200 and sorted(s[1][0].keys()) == ["reason", "state"], s)
        for who in ["anon", "customer", "partner"]:
            o = api(who, "POST", "rpc/admin_operational_bookings", {})
            record(f"T12c admin view refused for {who}", o[0] >= 400, o[0])
        v = api("customer2", "GET", f"vendor_availability?vendor_id=eq.{HALL}&select=note")
        record("T12d customer cannot read partner calendar notes", v[0] == 200 and v[1] == [], v)

        record("ISO-6 no browser request left localhost", not BLOCKED or all(PROD_REF not in u and "supabase" not in u for u in BLOCKED), sorted({re.sub(r"(https?://[^/]+).*", r"\1", u) for u in BLOCKED}))
        record("ISO-7 zero requests toward the hosted backend", not any(PROD_REF in u or "supabase.co" in u for u in BLOCKED), "")
        await browser.close()
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print(f"SUMMARY {passed}/{len(RESULTS)} passed")

asyncio.run(main())
