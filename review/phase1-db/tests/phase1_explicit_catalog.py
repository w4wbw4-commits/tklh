# ---------------- 016 explicit calendar actions + 017 catalog mapping (exec'd in run_phase1.py, db = "mig") ----------------
ADM = "00000000-0000-0000-0000-0000000000ad"
def as_(uid, q): return psql(db, "begin; " + _as(uid, q) + "; commit;")
def logs(vendor, action): return psql(db, f"select count(*) from partner_activity_log where vendor_id='{vendor}' and action='{action}'")[1]

# --- 016: men manual booking + women closure on the same day ---
d = "2031-01-10"
as_(V1U, f"""select set_manual_availability('{H}','{d}','booked','booked','blocked','{{"kind":"manual","section":"men","invoice_number":"EX-1"}}')""")
hid = psql(db, f"select id from vendor_availability where vendor_id='{H}' and date='{d}'")[1]
psql(db, f"insert into vendor_invoices(vendor_id,invoice_number,subtotal,vat_amount,total,status,source,availability_id) values ('{H}','EX-1',100,15,115,'unpaid','manual','{hid}')", check=True)
ok, o = as_(V1U, f"select cancel_manual_booking_entry('{H}','{d}','women',NULL,NULL,'x')")
record("E1 cancel-booking action refuses a closed section (no click-order inference)", (not ok) and "not_a_manual_booking" in o, o[:120])
ok, o = as_(V1U, f"select cancel_manual_booking_entry('{H}','{d}',NULL,NULL,'EX-1','x')")
record("E2 whole-day cancel refused while a section is closed (section required)", (not ok) and "section_required" in o, o[:120])
ok, o = as_(V1U, f"select remove_manual_closure('{H}','{d}','men')")
record("E3 remove-closure action refuses a booked section", (not ok) and "manual_closure_not_found" in o, o[:120])
ok, o = as_(V1U, f"select remove_manual_closure('{H}','{d}','women')")
record("E4 remove women closure keeps the men booking and its invoice", ok and vrow(H, d) == "booked|booked|-|false" and inv_status("EX-1") == "unpaid", (o[:80], vrow(H, d), inv_status("EX-1")))
record("E5 closure removal logged", logs(H, "manual_closure_removed") == "1", logs(H, "manual_closure_removed"))
note_kept = psql(db, f"select manual_note::jsonb->>'invoice_number' from vendor_availability where vendor_id='{H}' and date='{d}'")[1]
record("E6 booking note/invoice reference preserved after closure removal", note_kept == "EX-1", note_kept)
ok, o = as_(V1U, f"select cancel_manual_booking_entry('{H}','{d}',NULL,NULL,'EX-1','x')")
record("E7 cancel the remaining booking: day freed, invoice cancelled (kept), history logged",
       ok and vrow(H, d) == "none" and inv_status("EX-1") == "cancelled" and logs(H, "manual_booking_cancelled") != "0", (o[:80], vrow(H, d), inv_status("EX-1")))
# whole-day closure
d2 = "2031-01-11"
as_(V1U, f"select set_manual_availability('{H}','{d2}','blocked',NULL,NULL,NULL)")
ok, o = as_(V1U, f"select cancel_manual_booking_entry('{H}','{d2}',NULL,NULL,NULL,'x')")
record("E8 cancel-booking refuses a whole-day closure", (not ok) and "not_a_manual_booking" in o, o[:120])
ok, o = as_(V1U, f"select remove_manual_closure('{H}','{d2}',NULL)")
record("E9 remove whole-day closure frees the day", ok and vrow(H, d2) == "none", vrow(H, d2))
ok, o = as_(C1, f"select remove_manual_closure('{H}','{d}',NULL)")
record("E10 another user cannot remove a partner's closure", (not ok) and "not_authorized" in o, o[:120])
ok, o = psql(db, f"set role anon; select remove_manual_closure('{H}','{d}',NULL)")
record("E11 anon cannot call explicit actions", (not ok) and "permission denied" in o, o[:120])

# --- 017: catalog mapping ---
V7, V8, V9 = "00000000-0000-0000-0000-0000000000e7", "00000000-0000-0000-0000-0000000000e8", "00000000-0000-0000-0000-0000000000e9"
psql(db, f"""insert into vendors(id,user_id,business_name,category,weekday_price,weekend_price,approval_status,active,verified) values
 ('{V7}','{V1U}','Map Photo','photography',1000,1200,'approved',true,true),('{V8}','{V1U}','Map Decor','decor',800,900,'approved',true,true),
 ('{V9}','{V1U}','Unverified','decor',800,900,'approved',true,false)""", check=True)
psql(db, f"insert into packages(id,vendor_id,name,price,active,approval_status,section) values ('00000000-0000-0000-0000-0000000000e1','{V7}','p',1000,true,'approved','both')", check=True)
record("M0 migration creates NO mapping rows (no automatic assignment)", psql(db, "select count(*) from catalog_vendor_mappings")[1] == "0")
ok, o = as_(V1U, f"select admin_link_catalog_item('venue:1','{V7}',NULL,'partner','x')")
record("M1 non-admin cannot link", (not ok) and "not_authorized" in o, o[:100])
ok, o = as_(ADM, f"select admin_link_catalog_item('venue:1','{V9}',NULL,'partner','x')")
record("M2 unverified vendor rejected", (not ok) and "vendor_not_verified" in o, o[:100])
ok, o = as_(ADM, "select admin_link_catalog_item('Hall One','" + V7 + "',NULL,'partner','x')")
record("M3 free-text/name item id rejected (explicit catalog ids only)", (not ok) and "check" in o.lower(), o[:100])
ok, m1 = as_(ADM, f"select admin_link_catalog_item('venue:1','{V7}',NULL,'partner','approved by ops')")
record("M4 admin links venue:1 to a verified vendor", ok and len(m1) == 36, m1[:80])
ok, o = as_(ADM, f"select admin_link_catalog_item('decor:K-H1','{V8}','00000000-0000-0000-0000-0000000000e1','platform','x')")
record("M5 package must belong to the vendor", (not ok) and "package_not_verified" in o, o[:100])
pub = psql(db, "set role anon; select count(*)||'|'||string_agg(managed_by,',') from catalog_mappings_public()")[1]
record("M6 public read lists the active mapping with managed_by", pub == "1|partner", pub)
cols = psql(db, "set role anon; select string_agg(column_name::text, ',') from (select (json_each(row_to_json(t))).key column_name from catalog_mappings_public() t limit 1) x")[1]
record("M7 public read exposes no admin identity or reasons", "linked_by" not in cols and "reason" not in cols, cols)
ok, o = psql(db, "set role anon; select count(*) from catalog_vendor_mappings")
record("M8 anon cannot read the mapping table", (not ok) and "permission denied" in o, o[:100])
ok, o = as_(V1U, "select count(*) from catalog_vendor_mappings")
record("M9 partner sees no mapping rows (admin-only RLS)", ok and o == "0", o)
ok, m2 = as_(ADM, f"select admin_link_catalog_item('venue:1','{V8}',NULL,'platform','reassign')")
hist = psql(db, f"select (select count(*) from catalog_vendor_mappings where catalog_item_id='venue:1')||'|'||(select count(*) from catalog_vendor_mappings where catalog_item_id='venue:1' and unlinked_at is null)||'|'||(select replaced_by::text from catalog_vendor_mappings where id='{m1}')")[1]
record("M10 reassignment keeps the old row (closed, points to the new one)", ok and hist == f"2|1|{m2}", hist)
ok, o = psql(db, f"delete from catalog_vendor_mappings where id='{m1}'")
record("M11 history cannot be deleted (even by owner)", (not ok) and "append_only" in o, o[:100])
ok, o = psql(db, f"update catalog_vendor_mappings set vendor_id='{V7}' where id='{m2}'")
record("M12 an active mapping cannot be re-pointed in place", (not ok) and "append_only" in o, o[:100])
psql(db, f"update vendors set suspended_at = now() where id = '{V8}'")
pub = psql(db, "set role anon; select count(*) from catalog_mappings_public()")[1]
record("M13 suspended vendor's mapping disappears from public read (item back to pending)", pub == "0", pub)
psql(db, f"update vendors set suspended_at = null where id = '{V8}'")
ok, o = as_(ADM, "select admin_unlink_catalog_item('venue:1','')")
record("M14 unlink requires a reason", (not ok) and "reason_required" in o, o[:100])
ok, o = as_(ADM, "select admin_unlink_catalog_item('venue:1','vendor left')")
act = psql(db, "select count(*) from catalog_vendor_mappings where catalog_item_id='venue:1' and unlinked_at is null")[1]
tot = psql(db, "select count(*) from catalog_vendor_mappings")[1]
record("M15 unlink closes the mapping and keeps history", ok and act == "0" and tot == "2", (act, tot))
ok, o = psql(db, f"delete from vendors where id = '{V8}'")
record("M16 a vendor referenced by mapping history cannot be hard-deleted", not ok, o[:100])

# --- rollback 017 / 016 keep business rows; mapping history exported first ---
_b = psql(db, "select (select count(*) from vendor_availability)||'|'||(select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from partner_activity_log)")[1]
dump = "/tmp/phase1db_catalog_backup.csv"
r1 = subprocess.run(["psql","-XAtq",url(db),"-c",f"\\copy (select * from catalog_vendor_mappings order by linked_at) to '{dump}' csv header"], capture_output=True, text=True)
r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f","rollback/ROLLBACK_017.sql"], capture_output=True, text=True, cwd=str(ROOT))
r2 = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f","rollback/ROLLBACK_016.sql"], capture_output=True, text=True, cwd=str(ROOT))
_a = psql(db, "select (select count(*) from vendor_availability)||'|'||(select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from partner_activity_log)")[1]
lines = len(open(dump).read().strip().splitlines()) if r1.returncode == 0 else 0
record("R17 rollback 017+016 in one transaction each; bookings/invoices/availability/history unchanged; mapping history exported",
       r.returncode == 0 and r2.returncode == 0 and _a == _b and lines == 3, (r.stderr[:80], r2.stderr[:80], _b, _a, lines))
r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f","migrations/016_explicit_manual_actions.sql"], capture_output=True, text=True, cwd=str(ROOT))
r2 = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f","migrations/017_catalog_vendor_mapping.sql"], capture_output=True, text=True, cwd=str(ROOT))
r3 = subprocess.run(["psql","-XAtq",url(db),"-c",f"\\copy catalog_vendor_mappings from '{dump}' csv header"], capture_output=True, text=True)
record("R17b 016/017 re-apply and the exported mapping history restores intact",
       r.returncode == 0 and r2.returncode == 0 and r3.returncode == 0 and psql(db, "select count(*) from catalog_vendor_mappings")[1] == "2",
       (r.stderr[:80], r2.stderr[:80], r3.stderr[:120]))
