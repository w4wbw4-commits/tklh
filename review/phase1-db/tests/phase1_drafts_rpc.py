# ---------------- Task D: conflict-safe draft saves ----------------
C3 = "00000000-0000-0000-0000-0000000000c3"
psql(db, f"insert into auth.users(id,email) values ('{C3}','c3@test.invalid')")
ok, r = psql(db, "select status||'|'||version from save_customer_draft('{\"studio\":{\"v\":2},\"step\":1}'::jsonb, null)", uid=C3)
record("D: first save via RPC creates draft", r == "saved|1", r)
ok, r = psql(db, "select status||'|'||version from save_customer_draft('{\"step\":2}'::jsonb, 1)", uid=C3)
record("D: save with current version succeeds", r == "saved|2", r)
ok, r = psql(db, "select status||'|'||version||'|'||(payload->>'step') from save_customer_draft('{\"step\":9}'::jsonb, 1)", uid=C3)
record("D: stale device save returns conflict + server copy (no overwrite)", r == "conflict|2|2", r)
ok, r = psql(db, "select status from save_customer_draft('{}'::jsonb, null)")
record("D: unauthenticated save refused", not ok and "not_authenticated" in r, r[:80])
ok, r = psql(db, "set role anon; select save_customer_draft('{}'::jsonb, null)")
record("D: anon role has no execute on draft RPC", not ok and "permission denied" in r, r[:80])
ok, r = psql(db, "select count(*) from customer_drafts where user_id <> auth.uid()", uid=C3)
record("D: RPC is invoker-rights; RLS still isolates other users", r == "0", r)
outs = []
def sv(i):
    ok, o = psql(db, f"select status from save_customer_draft('{{\"dev\":{i}}}'::jsonb, 2)", uid=C3); outs.append(o)
ts=[threading.Thread(target=sv,args=(i,)) for i in range(10)]; [t.start() for t in ts]; [t.join() for t in ts]
record("D: 10 devices saving the same base version -> exactly 1 saved, 9 conflict", outs.count("saved") == 1 and outs.count("conflict") == 9, ",".join(sorted(set(outs))) + f" saved={outs.count('saved')}")
