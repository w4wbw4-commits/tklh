"""Phase 1 ISOLATED UI completion tests (partner calendar UI, wizard section, search modal,
draft conflict, admin, catalog). Same isolation rules as iso_browser.py: only 127.0.0.1:8091 (app copy)
and 127.0.0.1:54400 (local gateway -> disposable PostgreSQL) are reachable; everything else is aborted.
Fails closed before any browser step if a hosted-backend endpoint or credential is detected.
Run after harness/browser/setup_db.sh: python3 review/phase1-db/tests/browser/iso_ui.py
"""
import asyncio, json, os, re, subprocess, sys, time
from pathlib import Path
import requests
from playwright.async_api import async_playwright, expect

APP, GW = "http://127.0.0.1:8091", "http://127.0.0.1:54400"
SHOTS = Path(__file__).parent / "screenshots"; SHOTS.mkdir(exist_ok=True)
HALL, PHOTO, DECOR, HALL2 = ("00000000-0000-0000-0000-0000000000a" + x for x in "1236")
PKG_HALL2 = "00000000-0000-0000-0000-0000000000f5"
CUST2 = "00000000-0000-0000-0000-0000000000c2"
PROD_REF = "tircyaekosvrhzzegrbf"
PROD_MARKERS = [PROD_REF, "supabase.co", "tklh.sa", "lovable.app"]
UI_DAY = "2030-03-20"          # partner calendar UI scenario
WIZ_DAY, WIZ_CELL = "2026-11-20", "20"   # wizard date picker opens on the current month (Nov 2026)
FRI = "2030-03-15"              # Friday: catalog venues priced midweek-only are unavailable
for k in ["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE", "SUPABASE_DB_URL", "DATABASE_URL"]:
    os.environ.pop(k, None)

RESULTS = []
def record(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail)); print("PASS" if ok else "FAIL", name, "|", str(detail)[:220], flush=True)

def sql(q):
    r = subprocess.run(["psql", "-XAtq", "postgres://review@127.0.0.1:54331/browser?sslmode=disable", "-c", q], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else "ERR " + r.stderr.strip()

# ---------------- fail-closed isolation gate (before any browser or API step) ----------------
def gate():
    problems = []
    env_file = Path("/tmp/tklh-isolated/app/.env").read_text()
    if "127.0.0.1:54400" not in env_file: problems.append("app .env does not point at local gateway")
    for m in PROD_MARKERS:
        if m in env_file: problems.append(f".env contains {m}")
    h = requests.get(f"{GW}/__iso/health", timeout=5).json()
    if h.get("db") != "127.0.0.1:54331/browser": problems.append(f"gateway db {h}")
    # running isolated processes must not carry hosted-backend variables
    for name in ["postgrest", "gateway.ts", "vite --host 127.0.0.1 --port 8091"]:
        for pid in subprocess.run(["pgrep", "-f", name], capture_output=True, text=True).stdout.split():
            try:
                argv0 = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")[0].decode()
                if os.path.basename(argv0) not in ("postgrest", "bun", "node"): continue  # skip shells that merely mention the name
                environ = Path(f"/proc/{pid}/environ").read_bytes().decode(errors="ignore")
            except Exception: continue
            for m in PROD_MARKERS[:2]:
                if m in environ: problems.append(f"process {name} env carries {m}")
    pgrst = Path("/tmp/tklh-isolated/postgrest.conf").read_text()
    if "127.0.0.1:54331" not in pgrst or any(m in pgrst for m in PROD_MARKERS): problems.append("postgrest.conf not local")
    if sql("select count(*) from auth.users where email not like '%@test.invalid'") != "0": problems.append("non-synthetic users in DB")
    return problems

problems = gate()
record("ISO-G fail-closed gate (env, processes, PostgREST target, synthetic DB)", not problems, problems)
if problems:
    print("ABORT: isolation gate failed; no test touched anything."); sys.exit(2)

SESS = {w: requests.get(f"{GW}/__iso/session/{w}", timeout=5).json() for w in ["customer", "customer2", "partner", "admin"]}
ANON = re.search(r"VITE_SUPABASE_PUBLISHABLE_KEY=(.+)", Path("/tmp/tklh-isolated/app/.env").read_text()).group(1).strip()
def api(who, method, path, body=None, prefer=None):
    h = {"apikey": ANON, "Authorization": f"Bearer {SESS[who]['access_token'] if who != 'anon' else ANON}", "Content-Type": "application/json"}
    if prefer: h["Prefer"] = prefer
    r = requests.request(method, f"{GW}/rest/v1/{path}", headers=h, data=json.dumps(body) if body is not None else None, timeout=10)
    return r.status_code, (r.json() if r.text and r.headers.get("content-type", "").startswith("application/json") else r.text)

BLOCKED, SEEN = [], []
async def guard(route):
    u = route.request.url
    if u.startswith(APP) or u.startswith(GW) or u.startswith("data:") or u.startswith("blob:"):
        if u.startswith(GW): SEEN.append((route.request.method, u, route.request.post_data or ""))
        await route.continue_()
    else:
        BLOCKED.append(u); await route.abort()

async def signed_in(browser, who):
    ctx = await browser.new_context(viewport={"width": 1280, "height": 1800})
    await ctx.route("**/*", guard)
    page = await ctx.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    await page.goto(APP + "/robots.txt")
    if who != "anon":
        await page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["sb-127-auth-token", json.dumps(SESS[who])])
    return page

async def vendor_check(page, vendor, day, section=None):
    await page.goto(f"{APP}/v/{vendor}")
    box = page.get_by_label("التحقق من التوفر")
    await expect(box).to_be_visible(timeout=20000)
    await box.get_by_label("التاريخ").fill(day)
    if section: await box.get_by_label("القسم").select_option(section)
    await box.get_by_role("button", name="تحقق").click()
    res = box.get_by_label("نتيجة التوفر")
    await expect(res).to_be_visible(timeout=15000)
    return [await li.get_attribute("data-state") for li in await res.locator("li").all()]

async def admin_rows(page, tag):
    await page.goto(APP + "/admin")
    await page.get_by_role("button", name=re.compile("^الحجوزات")).first.click()
    table = page.get_by_label("الحجوزات التشغيلية")
    await expect(table).to_be_visible(timeout=20000)
    await page.get_by_label("سجل الحجوزات التشغيلي").screenshot(path=str(SHOTS / f"ui_admin_{tag}.png"))
    return [(await tr.get_attribute("data-kind"), await tr.get_attribute("data-vendor"), (await tr.inner_text()).replace("\n", " | "))
            for tr in await table.locator("tbody tr").all()]

def row(vendor, day):
    return sql(f"select coalesce(status::text,'-')||'/'||coalesce(men_status::text,'-')||'/'||coalesce(women_status::text,'-') from vendor_availability where vendor_id='{vendor}' and date='{day}'")

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        probe = await signed_in(browser, "anon")
        mod = await probe.evaluate("fetch('/src/integrations/supabase/client.ts').then(r=>r.text())")
        record("ISO-5 served client module has no hosted-backend reference", not any(m in mod for m in PROD_MARKERS[:2]), "")
        if any(m in mod for m in PROD_MARKERS[:2]):
            print("ABORT"); sys.exit(2)

        # ================= 1. partner calendar UI: create + targeted cancel =================
        part = await signed_in(browser, "partner")
        await part.goto(f"{APP}/partner/calendar?date={UI_DAY}")
        d = part.get_by_role("dialog")
        try:
            await expect(d.get_by_role("button", name="قسم الرجال")).to_be_visible(timeout=25000)
        except AssertionError:
            await part.screenshot(path="/tmp/browser/ui/fail.png"); print(part.url); print((await part.locator("body").aria_snapshot())[:2500]); raise
        await d.get_by_role("button", name="مؤكد").click(); await d.get_by_role("button", name="قسم الرجال").click()
        await d.get_by_role("button", name="التالي").click()
        await d.get_by_label("اسم العميل").fill("عميل واجهة تجريبي"); await d.get_by_label("الجوال").fill("+966500000777")
        await d.get_by_label("السعر").fill("1500"); await d.get_by_role("button", name="التالي").click()
        await d.get_by_role("button", name="حفظ الحدث").click()
        for _ in range(40):
            if row(HALL, UI_DAY): break
            await part.wait_for_timeout(500)
        await part.wait_for_timeout(1000)
        await part.screenshot(path=str(SHOTS / "ui_partner_saved.png"))
        print("DIALOG AFTER SAVE:", (await d.inner_text())[:300].replace("\n", " | ") if await d.count() else "closed")
        await part.keyboard.press("Escape")
        inv_no = sql(f"select string_agg(invoice_number, ',') from vendor_invoices where vendor_id='{HALL}' and availability_id=(select id from vendor_availability where vendor_id='{HALL}' and date='{UI_DAY}')")
        inv = "0" if not inv_no else str(len(inv_no.split(",")))
        record("U1 partner creates manual men-section booking in the calendar UI", row(HALL, UI_DAY) == "booked/booked/-", (row(HALL, UI_DAY), "invoices", inv))
        record("U1b mandatory invoice issued for the UI booking", inv not in ("0", "") and not inv.startswith("ERR"), inv)

        # partner also closes the women section that day (same request the calendar edit sends)
        note = sql(f"select manual_note from vendor_availability where vendor_id='{HALL}' and date='{UI_DAY}'")
        c = api("partner", "POST", "vendor_availability?on_conflict=vendor_id,date",
                {"vendor_id": HALL, "date": UI_DAY, "status": "booked", "men_status": "booked", "women_status": "blocked", "note": note},
                prefer="resolution=merge-duplicates,return=minimal")
        record("U1c women closure added next to the men booking", c[0] in (200, 201, 204) and row(HALL, UI_DAY) == "booked/booked/blocked", (c[0], row(HALL, UI_DAY)))

        cust = await signed_in(browser, "customer")
        m1, w1, dec = await vendor_check(cust, HALL, UI_DAY, "men"), await vendor_check(cust, HALL, UI_DAY, "women"), await vendor_check(cust, DECOR, UI_DAY)
        record("U2 customer: men + women held, same partner's decor still available", (m1, w1, dec) == (["unavailable"], ["unavailable"], ["available"]), (m1, w1, dec))

        # click the real list "حذف" button for that date
        SEEN.clear()
        part = await signed_in(browser, "partner")
        await part.goto(f"{APP}/partner/calendar")
        item = part.get_by_role("listitem").filter(has_text="٢٠ مارس ٢٠٣٠")
        await expect(item).to_be_visible(timeout=25000)
        await item.hover(); await item.get_by_role("button", name="خيارات الإلغاء").click()
        d = part.get_by_role("dialog"); await expect(d).to_be_visible(timeout=15000)
        nxt = d.get_by_role("button", name="التالي")
        for _ in range(2):
            if await nxt.count() and await nxt.is_visible(): await nxt.click()
        acts = d.get_by_test_id("manual-entry-actions")
        await expect(acts.get_by_role("button")).to_have_count(2, timeout=10000)
        await acts.screenshot(path=str(SHOTS / "ui_explicit_choice.png"))
        record("U3a both records on the day are offered as separate explicit actions",
               await acts.get_by_role("button", name=re.compile("إلغاء الحجز اليدوي.*قسم الرجال")).count() == 1
               and await acts.get_by_role("button", name=re.compile("إزالة الإغلاق.*قسم النساء")).count() == 1, await acts.inner_text())
        await acts.get_by_role("button", name=re.compile("إلغاء الحجز اليدوي")).click()
        await expect(part.get_by_text("أُلغي الحجز اليدوي")).to_be_visible(timeout=15000)
        calls = [(m, u.split("/rest/v1/")[-1].split("?")[0]) for m, u, _ in SEEN if "/rest/v1/" in u and m in ("POST", "DELETE", "PATCH")]
        record("U3 explicit booking cancel calls cancel_manual_booking_entry, never DELETE",
               ("POST", "rpc/cancel_manual_booking_entry") in calls and not any(m == "DELETE" for m, _ in calls), calls)
        sent = next((json.loads(b) for m, u, b in SEEN if u.endswith("rpc/cancel_manual_booking_entry")), {})
        record("U3b request targets the men section + its invoice", sent.get("_section") == "men" and bool(sent.get("_invoice_number")), sent)
        record("U3c only the men booking was removed; women closure kept", row(HALL, UI_DAY) == "blocked/-/blocked", row(HALL, UI_DAY))
        inv_st = sql(f"select string_agg(status::text, ',') from vendor_invoices where invoice_number='{inv_no}'")
        record("U3d invoice kept and marked cancelled (history preserved)", inv_st == "cancelled", inv_st)
        logs = sql(f"select count(*) from partner_activity_log where vendor_id='{HALL}' and action='manual_booking_cancelled' and details->>'date'='{UI_DAY}'")
        record("U3e cancellation written to partner history", logs == "1", logs)
        m2, w2 = await vendor_check(cust, HALL, UI_DAY, "men"), await vendor_check(cust, HALL, UI_DAY, "women")
        record("U3f customer: men available again, women still closed", (m2, w2) == (["available"], ["unavailable"]), (m2, w2))

        # sheet "حذف" on the remaining closure-only day lifts it through set_manual_availability
        SEEN.clear()
        part = await signed_in(browser, "partner")
        await part.goto(f"{APP}/partner/calendar?date={UI_DAY}")
        d = part.get_by_role("dialog")
        await expect(d).to_be_visible(timeout=25000)
        nxt = d.get_by_role("button", name="التالي")
        for _ in range(2):
            if await nxt.count() and await nxt.is_visible(): await nxt.click()
        await d.get_by_test_id("manual-entry-actions").get_by_role("button", name=re.compile("إزالة الإغلاق")).click()
        await expect(part.get_by_text("أُزيل الإغلاق")).to_be_visible(timeout=15000)
        calls = [(m, u.split("/rest/v1/")[-1].split("?")[0]) for m, u, _ in SEEN if "/rest/v1/" in u and m in ("POST", "DELETE", "PATCH")]
        record("U4 explicit closure removal calls remove_manual_closure, never DELETE",
               ("POST", "rpc/remove_manual_closure") in calls and not any(m == "DELETE" for m, _ in calls), calls)
        w3 = await vendor_check(cust, HALL, UI_DAY, "women")
        record("U4b customer: women available after closure lifted; invoice still on record", w3 == ["available"] and sql(f"select count(*) from vendor_invoices where invoice_number='{inv_no}'") == "1", w3)

        # ================= 2. wizard: selected vendor availability + section =================
        api("partner", "POST", "rpc/set_manual_availability", {"_vendor_id": HALL, "_date": WIZ_DAY, "_status": "booked", "_men": "booked", "_women": None,
                                                              "_note": json.dumps({"kind": "manual", "label": "حجز", "section": "men"})})
        record("W0 setup: men section held on wizard date", row(HALL, WIZ_DAY) == "booked/booked/-", row(HALL, WIZ_DAY))
        await cust.goto(f"{APP}/planner?vendorId={HALL}&category=hall")
        sec = cust.get_by_role("radiogroup", name="القسم المطلوب")
        await expect(sec).to_be_visible(timeout=25000)
        await cust.get_by_role("button", name="زواج").click()
        await cust.get_by_role("button", name=re.compile("^التاريخ")).click()
        await cust.get_by_role("gridcell", name=WIZ_CELL, exact=True).first.click()
        badge = cust.locator("[data-availability]").first
        states = {}
        for label, key in [("القاعة كاملة", "both"), ("قسم النساء", "women"), ("قسم الرجال", "men")]:
            SEEN.clear()
            await sec.get_by_role("radio", name=label).click()
            want = "available" if key == "women" else "unavailable"
            try: await expect(badge).to_have_attribute("data-availability", want, timeout=10000)
            except Exception: pass
            states[key] = await badge.get_attribute("data-availability")
            sent = [json.loads(b) for m, u, b in SEEN if u.endswith("rpc/service_availability") and b]
            states[key + "_sent"] = sent[-1].get("_section") if sent else None
        await cust.screenshot(path=str(SHOTS / "ui_wizard_section.png"))
        record("W1 wizard selected-vendor state recalculated per section (both/women/men)",
               (states["both"], states["women"], states["men"]) == ("unavailable", "available", "unavailable"), states)
        record("W1b each section choice re-queried the server with that section",
               (states["both_sent"], states["women_sent"], states["men_sent"]) == ("both", "women", "men"), states)
        await cust.goto(f"{APP}/planner?vendorId={HALL}&category=hall&section=women")
        sec = cust.get_by_role("radiogroup", name="القسم المطلوب")
        await expect(sec.get_by_role("radio", name="قسم النساء")).to_have_attribute("aria-checked", "true", timeout=20000)
        dis = [await sec.get_by_role("radio", name=n).is_disabled() for n in ["قسم الرجال", "القاعة كاملة"]]
        record("W2 section preset by the caller is kept; no conflicting second choice", all(dis), dis)
        await cust.goto(f"{APP}/planner?vendorId={DECOR}&category=decor")
        await expect(cust.get_by_text("المزوّد المختار").first).to_be_visible(timeout=20000)
        await cust.wait_for_timeout(1500)
        record("W3 no section picker for a non-venue provider", await cust.get_by_role("radiogroup", name="القسم المطلوب").count() == 0, "")

        # ================= 3. search detail modal + unavailable date + unresolved catalog =================
        plan = {"version": 1, "savedAt": int(time.time() * 1000), "city": "Riyadh", "eventType": "wedding", "date": FRI, "men": 50, "women": 50,
                "selected": ["hall"], "vision": "", "selectedChips": [], "budgetMode": None, "budget": 0, "allocations": {}, "enabledServices": {},
                "picks": {}, "packageSelection": None}
        guest = await signed_in(browser, "anon")
        await guest.evaluate("p => localStorage.setItem('tekillah_draft_plan', JSON.stringify(p))", plan)
        await guest.goto(APP + "/")
        prov = guest.locator("#tklh-providers")
        await prov.scroll_into_view_if_needed(timeout=30000)
        await prov.get_by_role("button", name=re.compile("قاعات")).first.click()
        cards = prov.locator(".pv-card")
        await expect(cards.first).to_be_visible(timeout=15000)
        seen_unavail = seen_pending = None
        n = await cards.count()
        for i in range(min(n, 30)):
            await cards.nth(i).click()
            dlg = guest.get_by_role("dialog")
            await expect(dlg).to_be_visible(timeout=10000)
            add = dlg.get_by_role("button", name=re.compile("أضفها لباقتي"))
            txt = await dlg.inner_text()
            if "وسط الأسبوع فقط" in txt and seen_unavail is None:
                seen_unavail = (await add.is_disabled(), "متاح في هذا التاريخ" not in txt)
                await dlg.screenshot(path=str(SHOTS / "ui_search_unavailable.png"))
            if await dlg.locator("[data-availability=pending]").count() and seen_pending is None:
                seen_pending = (await add.is_enabled(), await dlg.locator("[data-availability=pending]").inner_text())
                await dlg.screenshot(path=str(SHOTS / "ui_search_pending.png"))
            await dlg.get_by_role("button", name="إغلاق تفاصيل الخدمة").click()
            await expect(dlg).to_be_hidden(timeout=5000)
            if seen_unavail and seen_pending: break
        record("S1 search detail modal: venue on an unavailable date (Friday) cannot be added", seen_unavail == (True, True), seen_unavail)
        record("S2 search detail modal: unmapped catalog venue says coordinator confirms, add allowed", bool(seen_pending) and seen_pending[0] and "المنسق" in seen_pending[1], seen_pending)
        avail_claims = await prov.locator("[data-availability=available]").count()
        record("C1 unresolved catalog inventory never shown as 'available'", avail_claims == 0, avail_claims)
        await guest.goto(APP + "/package/basic")
        pend = guest.locator("[data-availability=pending]")
        await expect(pend.first).to_be_attached(timeout=20000)
        record("C2 TKLH package page labels unmapped options pending coordinator confirmation", True, await pend.first.inner_text())

        # ================= 4. customer draft recovery + conflict resolution =================
        sql(f"delete from customer_drafts where user_id='{CUST2}'")
        def wd(city, day, step=1):
            return {"kind": "wizard_v1", "savedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "package": None,
                    "wizard": {"step": step, "eventType": "wedding", "customEventName": "", "city": city, "date": day, "endDate": "", "flexibleDate": False,
                               "guests": 100, "menGuests": 0, "womenGuests": 0, "splitGuests": False, "selected": ["hall"], "pinnedVendorId": "",
                               "pinnedSection": "both", "visionPath": "team", "vision": "", "blocks": {}, "visionRefs": []}}
        a = wd("Jeddah", "2030-04-01")
        s = api("customer2", "POST", "rpc/save_customer_draft", {"_payload": a, "_base_version": None, "_client_updated_at": "2030-01-01T00:00:00Z"})
        record("D0 setup: server draft saved from 'another device'", s[0] == 200 and s[1][0]["status"] == "saved", s[1] if s[0] != 200 else s[1][0]["version"])
        c2 = await signed_in(browser, "customer2")
        local_b = wd("Dammam", "2030-05-01")
        await c2.evaluate("p => { localStorage.setItem('tklh_wizard_draft_v1', JSON.stringify(p)); localStorage.removeItem('tekillah_draft_sync'); }", local_b)
        await c2.goto(APP + "/planner")
        dlg = c2.get_by_role("dialog", name="لديك مسودتان مختلفتان")
        await expect(dlg).to_be_visible(timeout=25000)
        await dlg.screenshot(path=str(SHOTS / "ui_draft_conflict.png"))
        record("D1 conflict dialog shown when this device and the account hold different drafts", True, "")
        await dlg.get_by_role("button", name="أكمل بمسودة الجهاز الآخر").click()
        await expect(dlg).to_be_hidden(timeout=10000)
        lp = json.loads(await c2.evaluate("localStorage.getItem('tklh_wizard_draft_v1')"))["wizard"]
        record("D2 'other device' restores the account draft locally", lp.get("city") == "Jeddah" and lp.get("date") == "2030-04-01", (lp.get("city"), lp.get("date")))
        local_c = wd("Abha", "2030-06-01")
        await c2.evaluate("p => { localStorage.setItem('tklh_wizard_draft_v1', JSON.stringify(p)); localStorage.removeItem('tekillah_draft_sync'); }", local_c)
        await c2.goto(APP + "/planner")
        await expect(dlg).to_be_visible(timeout=25000)
        await dlg.get_by_role("button", name="أكمل بمسودة هذا الجهاز").click()
        await expect(dlg).to_be_hidden(timeout=10000)
        srv = ""
        for _ in range(20):
            srv = sql(f"select version||'|'||(payload->'wizard'->>'city') from customer_drafts where user_id='{CUST2}'")
            if srv.endswith("Abha"): break
            await c2.wait_for_timeout(500)
        record("D3 'this device' saves the local draft to the account (version bumped, nothing lost silently)", srv.split("|")[-1] == "Abha" and int(srv.split("|")[0]) >= 2, srv)
        await c2.goto(APP + "/planner"); await c2.wait_for_timeout(3000)
        record("D4 no repeat conflict after resolution", await dlg.count() == 0, "")

        # ================= 5. admin: manual + online bookings =================
        before = sql("select count(*) from bookings")
        pick = dict(plan, date="2030-03-12", savedAt=int(time.time() * 1000),
                    picks={"hall": {"vendorId": HALL2, "packageId": PKG_HALL2, "category": "hall", "price": 900, "section": "women"}})
        await cust.evaluate("p => localStorage.setItem('tekillah_draft_plan', JSON.stringify(p))", pick)
        await cust.goto(APP + "/dashboard")
        await expect(cust).to_have_url(re.compile(r"/checkout/"), timeout=30000)
        record("A0 customer online booking created through the app", int(sql("select count(*) from bookings")) == int(before) + 1, cust.url)
        adm = await signed_in(browser, "admin")
        rows = await admin_rows(adm, "ui")
        record("A1 admin: online booking listed as TKLH source with women section",
               any(k == "customer_booking" and v == HALL2 and "النساء" in t for k, v, t in rows), [t[:110] for k, _, t in rows if k == "customer_booking"])
        record("A2 admin: manual booking on wizard date listed as partner manual (men)",
               any(k == "manual_booking" and v == HALL and WIZ_DAY in t and "الرجال" in t for k, v, t in rows), "")
        record("A3 admin: UI cancellation kept in history with reason",
               any(k == "manual_history" and UI_DAY in t and "إلغاء حجز يدوي" in t for k, _, t in rows), [t[:120] for k, _, t in rows if k == "manual_history" and UI_DAY in t])
        record("A4 admin: no calendar closure shown as customer booking",
               not any(k == "customer_booking" and v == HALL for k, v, _ in rows), "")
        pay = sql("select coalesce(sum(amount),0) from payments")
        record("A5 revenue still from payments only (manual amounts excluded)", pay in ("0", "0.00"), pay)

        record("ISO-6 browser never reached a non-local host except blocked font CDN",
               all("fonts.g" in u for u in BLOCKED), sorted({re.sub(r"(https?://[^/]+).*", r"\1", u) for u in BLOCKED}))
        record("ISO-7 zero requests toward the hosted backend", not any(m in u for u in BLOCKED for m in PROD_MARKERS), "")
        await browser.close()
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print(f"SUMMARY {passed}/{len(RESULTS)} passed")

asyncio.run(main())
