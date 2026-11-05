# ---------------- Venue sections + suspended pending bookings (exec'd in run_phase1.py) ----------------
def sma(day, status="'blocked'", men="NULL", women="NULL", note="NULL", who=None):
    return (f"set local request.jwt.claim.sub='{who}'; set local role authenticated; " if who else "") + f"select set_manual_availability('{H}','{day}',{status},{men},{women},{note})"
def row(day):
    return psql(db, f"select coalesce(status::text,'-')||'|'||coalesce(men_status::text,'-')||'|'||coalesce(women_status::text,'-')||'|'||(booking_id is not null)||'|'||coalesce(manual_men_status::text,'-')||'|'||coalesce(manual_women_status::text,'-') from vendor_availability where vendor_id='{H}' and date='{day}'")[1]
def live(day, sec=None):
    w = f" and booking_section='{sec}'" if sec else ""
    return psql(db, f"select count(*) from bookings where vendor_id='{H}' and event_date='{day}' and status in ('pending','confirmed'){w}")[1]

# rules
expect_ok(db, "S: partner closes men section (RPC)", sma("2028-03-01", men="'blocked'"), uid=V1U)
expect_ok(db, "S: women booking beside men closure -> allowed", bk(H, "2028-03-01", section="'women'"))
record("S: row shows men closed + women pending, closure remembered", row("2028-03-01") == "pending|blocked|pending|true|blocked|-", row("2028-03-01"))
expect_err(db, "S: men booking on men closure -> rejected", bk(H, "2028-03-01", section="'men'", customer=C2), "date_held_manually")
expect_err(db, "S: whole-venue booking on men closure -> rejected", bk(H, "2028-03-02", section="'both'") .replace("2028-03-02","2028-03-01"), "")
expect_ok(db, "S: women closure", sma("2028-03-03", women="'blocked'"), uid=V1U)
expect_ok(db, "S: men booking beside women closure -> allowed", bk(H, "2028-03-03", section="'men'"))
expect_err(db, "S: women booking on women closure -> rejected", bk(H, "2028-03-03", section="'women'", customer=C2), "date_held_manually")
expect_ok(db, "S: whole-venue closure", sma("2028-03-04"), uid=V1U)
for sec in ("men","women","both"):
    expect_err(db, f"S: {sec} booking on whole-venue closure -> rejected", bk(H, "2028-03-04", section=f"'{sec}'"), "date_")
expect_ok(db, "S: men booking on free day", bk(H, "2028-03-05", section="'men'"))
expect_err(db, "S: whole-venue closure over men booking -> rejected", sma("2028-03-05"), "availability_has_booking", uid=V1U)
expect_err(db, "S: men closure over men booking -> rejected", sma("2028-03-05", men="'blocked'"), "availability_has_booking", uid=V1U)
expect_ok(db, "S: women closure beside men booking -> allowed (RPC on booked day)", sma("2028-03-05", women="'blocked'"), uid=V1U)
record("S: merged row keeps men booking visible + women closure", row("2028-03-05") == "pending|pending|blocked|true|-|blocked", row("2028-03-05"))
expect_err(db, "S: direct upsert over booked row still rejected", f"insert into vendor_availability(vendor_id,date,status) values ('{H}','2028-03-05','blocked') on conflict (vendor_id,date) do update set status='blocked'", "availability_has_booking", uid=V1U)
expect_err(db, "S: whole-venue booking where women closed -> rejected", bk(H, "2028-03-05", section="'both'", customer=C2), "")
expect_ok(db, "S: partner records manual men booking, then women (existing 2-section flow)", f"insert into vendor_availability(vendor_id,date,status,men_status) values ('{H}','2028-03-06','booked','booked'); update vendor_availability set women_status='booked' where vendor_id='{H}' and date='2028-03-06'", uid=V1U)
expect_err(db, "S: online booking on fully manual-booked day -> rejected", bk(H, "2028-03-06", section="'women'"), "date_")
expect_err(db, "S: non-venue partner cannot set sections", f"select set_manual_availability('{D}','2028-03-07','blocked','blocked',NULL,NULL)", "sections_not_supported", uid=V1U)
expect_err(db, "S: other partner cannot change this calendar", sma("2028-03-08"), "not_authorized", uid=V2U)
expect_err(db, "S: customer cannot change calendar", sma("2028-03-08"), "not_authorized", uid=C1)

# cancellation / reschedule / reactivation with section holds
wb = psql(db, f"select id from bookings where vendor_id='{H}' and event_date='2028-03-01' and booking_section='women'")[1]
expect_ok(db, "S: cancel women booking beside men closure", f"update bookings set status='cancelled' where id='{wb}'")
record("S: after cancel, men closure restored as partner row (not deleted)", row("2028-03-01") == "blocked|blocked|-|false|blocked|-", row("2028-03-01"))
expect_ok(db, "S: reactivate women booking (section still free) -> allowed", f"update bookings set status='pending' where id='{wb}'")
expect_err(db, "S: switch it to whole venue -> rejected (men closed)", f"update bookings set booking_section='both' where id='{wb}'", "")
expect_ok(db, "S: reschedule women booking to free day", f"update bookings set event_date='2028-03-09' where id='{wb}'")
record("S: old day returns to men closure only", row("2028-03-01") == "blocked|blocked|-|false|blocked|-", row("2028-03-01"))
expect_ok(db, "S: reschedule back beside men closure -> allowed", f"update bookings set event_date='2028-03-01' where id='{wb}'")
expect_err(db, "S: reschedule women booking onto women closure day -> rejected", f"update bookings set event_date='2028-03-03' where id='{wb}'", "")
expect_ok(db, "S: partner lifts men closure on merged day", sma("2028-03-01", status="NULL"), uid=V1U)
record("S: lifting closure leaves booking intact", row("2028-03-01") == "pending|-|pending|true|-|-", row("2028-03-01"))
expect_ok(db, "S: cancel last booking", f"update bookings set status='cancelled' where id='{wb}'")
ok, n = psql(db, f"select count(*) from vendor_availability where vendor_id='{H}' and date='2028-03-01'")
record("S: empty day removed", n == "0", n)

# concurrency
def races(name, day, a, b, want):
    n, errs = race(db, 2, lambda i: (a if i == 0 else "select pg_sleep(0.02); " + b))
    record(name, want(n, day), f"{n} ok; row={row(day)}; live={live(day)}")
d="2028-04-01"; races("S race: men closure vs women booking -> both succeed", d, sma(d, men="'blocked'", who=V1U), bk(H, d, section="'women'"), lambda n,d: n == 2 and row(d).startswith("pending|blocked|pending|true"))
d="2028-04-02"; races("S race: women closure vs men booking -> both succeed", d, sma(d, women="'blocked'", who=V1U), bk(H, d, section="'men'"), lambda n,d: n == 2 and row(d).startswith("pending|pending|blocked|true"))
d="2028-04-03"; races("S race: whole closure vs men booking -> exactly one", d, sma(d, who=V1U), bk(H, d, section="'men'"), lambda n,d: n == 1)
d="2028-04-04"; races("S race: whole booking vs men closure -> exactly one", d, bk(H, d, section="'both'"), sma(d, men="'blocked'", who=V1U), lambda n,d: n == 1)
# the RPC calls need a partner identity inside race(): wrap with role switch
bad = []
for k in range(5):
    d = f"2028-05-{k+10:02d}"
    def mix(i, d=d):
        return [sma(d, men="'blocked'", who=V1U),
                bk(H, d, section="'women'"), bk(H, d, section="'men'", customer=C2), bk(H, d, section="'women'", customer=C2),
                sma(d, who=V1U)][i]
    race(db, 5, mix, hold=0.1)
    r = row(d); m, w, b = live(d, "men"), live(d, "women"), live(d, "both")
    st, men, women, linked, mm, mw = r.split("|")
    ok = (int(m) + (1 if mm != '-' or (st=='blocked' and men=='-' and women=='-') else 0) <= 1 and int(w) <= 1 and int(b) == 0
          and (int(m) == 0 or men in ('pending','booked')) and (int(w) == 0 or women in ('pending','booked')))
    whole = r.startswith("blocked|-|-|false")
    if not ok or (whole and (m != "0" or w != "0")): bad.append(f"{d}:{r} m={m} w={w}")
record("S race: 5x5 mixed section closures/bookings -> never double-held or hidden", not bad, ",".join(bad) or "all consistent")
n, _ = race(db, 6, lambda i: bk(H, "2028-04-05", section=["'men'","'women'"][i % 2], customer=[C1,C2][i//3 % 2]))
record("S race: 6 simultaneous section bookings -> exactly 1 men + 1 women", n == 2 and live("2028-04-05","men") == "1" and live("2028-04-05","women") == "1", f"{n} ok")


# ---------------- suspended partner: pending bookings kept, admin acts explicitly ----------------
sp = expect_ok(db, "P: pending booking before suspension", bk(D, "2028-06-01") + " returning id")
sc = expect_ok(db, "P: confirmed booking before suspension", bk(D, "2028-06-02", customer=C2) + " returning id")
psql(db, f"update bookings set status='confirmed' where id='{sc}'")
expect_ok(db, "P: admin suspends decor partner", f"select admin_set_vendor_suspension('{D}', true, 'review')", uid=ADM)
ok, st = psql(db, f"select string_agg(status::text, ',' order by event_date) from bookings where id in ('{sp}','{sc}')")
record("P: suspension auto-cancels nothing", st == "pending,confirmed", st)
ok, lst = psql(db, f"select count(*) from admin_suspended_vendor_bookings() where vendor_id='{D}' and booking_id in ('{sp}','{sc}')", uid=ADM)
record("P: admin attention list shows both live bookings", lst == "2", lst)
expect_err(db, "P: partner cannot read admin attention list", "select * from admin_suspended_vendor_bookings()", "not_authorized", uid=V1U)
expect_err(db, "P: new confirmation blocked", f"update bookings set status='confirmed' where id='{sp}'", "vendor_suspended")
expect_ok(db, "P: admin explicitly cancels pending booking", f"update bookings set status='cancelled', cancelled_by_role='admin' where id='{sp}'", uid=ADM)
B5 = "00000000-0000-0000-0000-0000000000a5"
psql(db, f"select admin_set_vendor_suspension('{B5}', true)", uid=ADM)
expect_err(db, "P: reassignment to a suspended partner refused", f"select admin_replace_booking_vendor('{sp}','{B5}')", "المزود البديل غير متاح", uid=ADM)
psql(db, f"select admin_set_vendor_suspension('{B5}', false)", uid=ADM)
nb = expect_ok(db, "P: admin reassigns to an active partner via existing rule", f"select admin_replace_booking_vendor('{sp}','00000000-0000-0000-0000-0000000000a5')", uid=ADM)
ok, link = psql(db, f"select (replaced_by_booking_id is not null)||'|'||status from bookings where id='{sp}'")
record("P: original booking kept with replacement link (history preserved)", link == "true|cancelled", link)
ok, n = psql(db, f"select count(*) from payments where vendor_id='{D}'")
psql(db, f"select admin_set_vendor_suspension('{D}', false)", uid=ADM)
