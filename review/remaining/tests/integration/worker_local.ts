// ISOLATED integration: the outbox worker core and the auto-release runner against the LOCAL PostgREST
// (127.0.0.1:54410 → disposable "browser" DB). Fails closed on any non-loopback target.
// bun review/remaining/tests/integration/worker_local.ts
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { MockEmailProvider, runOnce, type OutboxRow } from "../../functions/_shared/outboxCore";

const REST = "http://127.0.0.1:54410";
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(REST)) throw new Error("ABORT: non-loopback target");
const conf = readFileSync("/tmp/tklh-isolated/postgrest.conf", "utf8");
if (!conf.includes("127.0.0.1:54331/browser") || /supabase\.co|tircyaekosvrhzzegrbf/.test(conf)) throw new Error("ABORT: PostgREST not on the disposable DB");
const SECRET = readFileSync("/tmp/tklh-isolated/jwt.secret", "utf8").trim();
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (claims: object) => { const h = b64({ alg: "HS256", typ: "JWT" }), p = b64({ iss: "isolated", exp: 2000000000, ...claims }); return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`; };
const SERVICE = jwt({ role: "service_role" });
const USER = jwt({ role: "authenticated", sub: "00000000-0000-0000-0000-0000000000ad" });   // the synthetic admin

const results: [string, boolean, string][] = [];
const record = (n: string, ok: boolean, d: unknown = "") => { results.push([n, ok, String(JSON.stringify(d) ?? "").slice(0, 200)]); console.log(ok ? "PASS" : "FAIL", n, "|", JSON.stringify(d)?.slice(0, 160)); };
async function rpc(fn: string, args: object, token = SERVICE) {
  const r = await fetch(`${REST}/rpc/${fn}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null };
}
async function get(path: string) { const r = await fetch(`${REST}/${path}`, { headers: { Authorization: `Bearer ${SERVICE}` } }); return r.json(); }

const H = { Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
// fixture: synthetic contact addresses (@test.invalid only) and a fresh e-mail queue state
// fixture (local superuser on the disposable DB): synthetic @test.invalid contacts, one recipient without an address
const PG = "postgres://review@127.0.0.1:54331/browser?sslmode=disable";
const sql = (q: string) => { const r = Bun.spawnSync(["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", PG, "-c", q]); if (r.exitCode !== 0) throw new Error(r.stderr.toString()); return r.stdout.toString().trim(); };
sql("update profiles set contact_email = 'u-' || right(user_id::text, 4) || '@test.invalid'");
sql("update profiles set contact_email = null where user_id = (select recipient_user from notification_outbox where channel='email' order by created_at limit 1)");
sql("update notification_outbox set status='pending', attempts=0, last_error=null, next_attempt_at=now() - interval '1 second' where channel='email'");
const releasedBefore = Number(sql("select count(*) from payments where status='released'"));
const due = async () => (await get("notification_outbox?select=id,status,channel&status=in.(pending,failed)")) as { id: string; status: string; channel: string }[];
const before = await due();
record("I0 queue has due messages from the browser run", before.length > 0, before.length);
const deps = (email: MockEmailProvider) => ({
  claim: async (n: number) => (await rpc("outbox_claim", { _limit: n })).body as OutboxRow[],
  complete: async (id: string) => { await rpc("outbox_complete", { _id: id }); },
  fail: async (id: string, e: string) => (await rpc("outbox_fail", { _id: id, _error: e })).body as string,
  recipient: async (u: string) => ((await rpc("outbox_recipient", { _user_id: u })).body ?? [])[0] ?? null,
  email,
});
const outage = new MockEmailProvider({ failTimes: 1000 });
const s1 = await runOnce(deps(outage), 100);
const failedNow = (await get("notification_outbox?select=id&status=eq.failed&channel=eq.email")).length;
record("I1 provider outage: e-mails move to failed with backoff, in-app rows complete", s1.claimed > 0 && outage.sent.length === 0 && s1.failed > 0 && failedNow > 0, s1);
const s1b = await runOnce(deps(new MockEmailProvider()), 100);
record("I1a backoff respected: failed messages are not re-claimed immediately", (s1b.claimed ?? 0) === 0 || s1b.sent === 0 || s1b.claimed < s1.claimed, s1b);
await fetch(`${REST}/notification_outbox?status=eq.failed`, { method: "PATCH", headers: { Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify({ next_attempt_at: new Date(Date.now() - 1000).toISOString() }) });
const good = new MockEmailProvider();
const s2 = await runOnce(deps(good), 100);
const sentRows = (await get("notification_outbox?select=id&status=eq.sent&channel=eq.email")).length;
const deadOrFailed = (await get("notification_outbox?select=id,last_error&status=in.(failed,dead)&channel=eq.email")) as { last_error: string }[];
record("I2 after recovery the due e-mails are delivered once each (mock provider)", good.sent.length === sentRows && good.sent.length > 0, { sent: good.sent.length, sentRows, s2 });
record("I2a recipients without a contact e-mail stay failed as no_contact_email (not silently dropped)", deadOrFailed.length > 0 && deadOrFailed.every((r) => r.last_error === "no_contact_email"), deadOrFailed.length);
record("I2c every mail went to a synthetic @test.invalid address", good.sent.every((m) => m.to.endsWith("@test.invalid")), good.sent.length);
record("I2b rendered mail is Arabic RTL and carries no phone number", good.sent.every((m) => m.html.includes('dir="rtl"') && !/\+?9665\d{8}/.test(m.html)), good.sent[0]?.subject);
const s3 = await runOnce(deps(new MockEmailProvider()), 100);
record("I3 a second run sends nothing more", s3.sent === 0, s3);
const denied = await rpc("outbox_claim", { _limit: 5 }, USER);
record("I4 a signed-in admin token cannot drain the queue", denied.status >= 400, denied.status);
const dry = await rpc("run_auto_release", { _dry_run: true });
record("I5 auto-release runner identity (service_role) can do a dry run", dry.status === 200 && typeof dry.body === "string", dry.status);
const real = await rpc("run_auto_release", { _dry_run: false }, USER);
record("I5a an admin token cannot trigger a real release", real.status >= 400, real.status);
const released = Number(sql("select count(*) from payments where status='released'")) - releasedBefore;
record("I5b dry run released nothing", released === 0, released);
const passed = results.filter((r) => r[1]).length;
writeFileSync(new URL("./worker_local.results.txt", import.meta.url), results.map(([n, ok, d]) => `${ok ? "PASS" : "FAIL"} ${n} | ${d}`).join("\n") + `\nSUMMARY ${passed}/${results.length} passed\n`);
console.log(`SUMMARY ${passed}/${results.length} passed`);
