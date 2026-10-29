// P0 end-to-end: REAL auth server (GoTrue 2.180.0) + REAL PostgreSQL 17 + a
// loopback mail sink that plays "whoever receives mail for a recipient
// domain". Sign-up disabled, auto-confirm off (recommended production
// settings). Nothing leaves the machine; the harness refuses non-loopback.
import { createHmac, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { GoTrueAdminApi, GoTrueClient } from "@supabase/auth-js";
import {
  IDENTITY_DOMAIN, LEGACY_IDENTITY_DOMAIN, findPhoneIdentity, identityEmail, legacyIdentityEmail, signInPhonePasswordDual,
} from "../../functions/_shared/identity-domain.ts";
import { runMigration, type AdminApi } from "../../functions/_shared/identity-domain-migrate.ts";
import { CONFIRM_FORWARD, createMigrateHandler } from "../../functions/identity-domain-migrate/handler.ts";
import { rpcStore, supabaseAuthAdmin, type ServiceClient } from "../../../phase1-auth/functions/_shared/otp-v2/adapters.ts";
import { customerSignIn, partnerReset, startChallenge, type FlowDeps } from "../../../phase1-auth/functions/_shared/otp-v2/flows.ts";
import type { AuthAdmin, Profiles } from "../../../phase1-auth/functions/_shared/otp-v2/ports.ts";
import { testNet as net } from "../../../phase1-auth/tests/helpers/net.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const E = process.env;
const enabled = !!(E.MAIL_URL && E.MAIL_SECRET && E.MAIL_DB && E.MAIL_DIR);
const loop = (u: string) => {
  if (!["127.0.0.1", "localhost"].includes(new URL(u).hostname) || /supabase|lovable|pooler/i.test(u)) throw new Error("refusing non-loopback");
  return u;
};
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const jwt = (secret: string, claims: Record<string, unknown>) => {
  const h = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64u(JSON.stringify({ iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, ...claims }));
  return `${h}.${p}.${b64u(createHmac("sha256", secret).update(`${h}.${p}`).digest())}`;
};
const claimsOf = (t: string) => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()) as Record<string, unknown>;

let URL_: string, anon: string, db: postgres.Sql, svcDb: postgres.Sql, admin: GoTrueAdminApi, mailDir: string;
const PW = () => "Pw" + randomBytes(6).toString("hex") + "7";
const RUN = randomBytes(2).readUInt16BE(0);
let seq = 0;
const nextPhone = () => `+9665${String(30_000_000 + RUN * 997 + ++seq * 13).slice(-8)}`;

const post = (path: string, body: unknown, bearer?: string) => fetch(`${URL_}${path}`, {
  method: "POST", headers: { "content-type": "application/json", apikey: anon, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
  body: JSON.stringify(body),
});
const passwordGrant = (email: string, password: string) => post("/token?grant_type=password", { email, password });
const mails = () => readdirSync(mailDir).filter((f) => f.endsWith(".eml")).sort().map((f) => readFileSync(`${mailDir}/${f}`, "utf8"));
async function waitMail(count: number) {
  for (let i = 0; i < 40 && mails().length < count; i++) await new Promise((r) => setTimeout(r, 100));
  return mails();
}
const qpDecode = (s: string) => s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const rolesOf = async (id: string) => (await db`select role::text r from public.user_roles where user_id = ${id} order by 1`).map((x) => x.r as string);
const adminApi = () => admin as unknown as AdminApi;

/** Simulates the live state: identities created on the LEGACY domain (as the live functions do today). */
async function legacyUser(opts: { password?: string; roles?: string[] } = {}) {
  const phone = nextPhone();
  const { data, error } = await admin.createUser({ email: legacyIdentityEmail(phone), password: opts.password ?? PW(), email_confirm: true,
    user_metadata: { phone, display_name: phone } });
  if (error) throw error;
  const id = data.user!.id;
  for (const r of opts.roles ?? []) await db`insert into public.user_roles (user_id, role) values (${id}, ${r}) on conflict do nothing`;
  await db`insert into public.review_owned_rows (user_id, kind) values (${id}, 'booking'), (${id}, 'payment'), (${id}, 'invoice')`;
  return { phone, id };
}
const owned = async (id: string) => (await db`select kind from public.review_owned_rows where user_id = ${id} order by kind`).map((r) => r.kind);
const replicaAutoGrant = (emails: string[]) => db.unsafe(`
  CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
  BEGIN IF NEW.email IN (${emails.map((e) => `'${e}'`).join(",")}) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin'), (NEW.id, 'vendor') ON CONFLICT DO NOTHING;
  END IF; RETURN NEW; END; $f$;
  DROP TRIGGER IF EXISTS trg_auto_grant_primary_admin ON auth.users;
  CREATE TRIGGER trg_auto_grant_primary_admin AFTER INSERT OR UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION public.auto_grant_primary_admin();`);

function deps(): FlowDeps & { sms: { codes: Map<string, string> } } {
  const TABLE = new Set(["otp_v2_issue", "otp_v2_verify", "otp_v2_network_check"]);
  const ARGS: Record<string, string[]> = {
    otp_v2_issue: ["_phone", "_purpose", "_salt", "_code_hash"], otp_v2_verify: ["_challenge_id", "_phone", "_purpose", "_code_hash"],
    otp_v2_mark_delivery: ["_challenge_id", "_status", "_provider_ref"], otp_v2_salt: ["_challenge_id", "_phone", "_purpose"],
    otp_v2_account_for_phone: ["_phone"], otp_v2_network_check: ["_action", "_phone", "_ip_hash", "_net_hash", "_ip_known", "_phone_tag"],
    otp_v2_security_event: ["_event", "_ip_tag", "_phone_tag"],
  };
  const rpc: Pick<ServiceClient, "rpc"> = { async rpc(fn, args) {
    const names = ARGS[fn]; const ph = names.map((n, i) => `${n} => $${i + 1}`).join(", ");
    const vals = names.map((n) => (args[n] ?? null) as string | boolean | null);
    try {
      if (TABLE.has(fn)) return { data: (await svcDb.unsafe(`select * from public.${fn}(${ph})`, vals)).map((r) => ({ ...r })), error: null };
      return { data: (await svcDb.unsafe(`select public.${fn}(${ph}) as v`, vals))[0]?.v ?? null, error: null };
    } catch (e) { return { data: null, error: { code: (e as { code?: string }).code } }; }
  } };
  const codes = new Map<string, string>();
  const real = supabaseAuthAdmin({ auth: { admin: admin as unknown as ServiceClient["auth"]["admin"] } });
  const auth: AuthAdmin = { createPhoneUser: real.createPhoneUser, setPassword: real.setPassword,
    async sessionTokenHash() { return "not-minted-in-review-" + "x".repeat(8); } };
  const profiles: Profiles = { get: async () => null, save: async () => true };
  return { store: rpcStore(rpc), auth, profiles, pepper: "p0-e2e-pepper-" + "z".repeat(24),
    sms: { enabled: true, codes, async send(to: string, body: string) { const m = /(\d{6})/.exec(body); if (m) codes.set(to, m[1]); return { status: "accepted" as const, providerRef: "r" + randomBytes(3).toString("hex") }; } },
  } as never;
}

describe.skipIf(!enabled)("P0 identity domain: real auth server + mail sink (loopback)", () => {
  beforeAll(async () => {
    URL_ = loop(E.MAIL_URL!); loop(E.MAIL_DB!); mailDir = E.MAIL_DIR!;
    anon = jwt(E.MAIL_SECRET!, { role: "anon" });
    const svc = jwt(E.MAIL_SECRET!, { role: "service_role" });
    admin = new GoTrueAdminApi({ url: URL_, headers: { Authorization: `Bearer ${svc}`, apikey: svc } });
    db = postgres(E.MAIL_DB!, { max: 2, onnotice: () => {} });
    const u = new URL(E.MAIL_DB!); u.username = "svc_login";
    svcDb = postgres(u.toString(), { max: 10, onnotice: () => {} });
    const g = await db`select count(*)::int n from pg_namespace where nspname in ('supabase_migrations','drizzle')`;
    if (g[0].n !== 0) throw new Error("refusing: looks like a real project database");
    await db.unsafe(readFileSync(here("../../../phase1b/harness/app-bootstrap.sql"), "utf8"));
    await db.unsafe(readFileSync(here("../../../phase1-auth/migrations/001_phone_otp_v2.sql"), "utf8"));
    await db.unsafe(readFileSync(here("../../../phase1-auth/migrations/002_otp_v2_network_limits_and_identity.sql"), "utf8"));
    await db`update public.otp_v2_settings set identity_cutoff = now() + interval '1 day'`; // seeded legacy users count as pre-cutoff
    await db.unsafe(`CREATE TABLE IF NOT EXISTS public.review_owned_rows (id bigint generated always as identity primary key,
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, kind text NOT NULL)`);
  });
  afterAll(async () => { if (db) await Promise.all([db.end(), svcDb.end()]); });

  // ------------------------------------------------------------- threat
  it("THREAT (before): a public password-recovery request for a legacy admin identity mails a working reset link to whoever receives mail for the legacy domain", async () => {
    const victim = await legacyUser({ password: PW(), roles: ["admin", "vendor"] });
    const before = mails().length;
    const r = await post("/recover", { email: legacyIdentityEmail(victim.phone) });
    expect(r.status).toBe(200);
    const m = (await waitMail(before + 1))[before];
    expect(m).toContain(`X-Rcpt: ${legacyIdentityEmail(victim.phone)}`);
    const link = /https?:\/\/[^\s"<>]+\/verify\?[^\s"<>]+/.exec(qpDecode(m))![0].replace(/&amp;/g, "&");
    const v = await fetch(link, { redirect: "manual" });
    const loc = v.headers.get("location") ?? "";
    const access = /access_token=([^&]+)/.exec(loc)?.[1];
    expect(access).toBeTruthy();
    const attackerPw = PW();
    const put = await fetch(`${URL_}/user`, { method: "PUT", headers: { "content-type": "application/json", apikey: anon, Authorization: `Bearer ${access}` }, body: JSON.stringify({ password: attackerPw }) });
    expect(put.status).toBe(200);
    expect((await passwordGrant(legacyIdentityEmail(victim.phone), attackerPw)).status).toBe(200);
    expect(await rolesOf(victim.id)).toContain("admin"); // full admin takeover
  });

  it("recovery for an UNCONFIRMED synthetic identity: records whether the auth server mails it", async () => {
    const phone = nextPhone();
    await admin.createUser({ email: legacyIdentityEmail(phone), password: PW(), email_confirm: false });
    const before = mails().length;
    const r = await post("/recover", { email: legacyIdentityEmail(phone) });
    await new Promise((x) => setTimeout(x, 800));
    console.log("UNCONFIRMED_RECOVERY", JSON.stringify({ status: r.status, mailed: mails().length > before }));
    expect([200, 400, 422, 429]).toContain(r.status);
  });

  // ---------------------------------------------------------- gate G3
  it("GATE G3: renaming admins while the auto-grant trigger exists lets the freed legacy email become admin", async () => {
    const a = await legacyUser({ roles: ["admin", "vendor"] });
    await replicaAutoGrant([legacyIdentityEmail(a.phone)]);
    await admin.updateUserById(a.id, { email: identityEmail(a.phone), email_confirm: true });
    const { data: squat } = await admin.createUser({ email: legacyIdentityEmail(a.phone), password: PW(), email_confirm: true });
    expect(await rolesOf(squat.user!.id)).toEqual(["admin", "customer", "vendor"]);
    await db.unsafe(readFileSync(here("../../migrations/004_identity_domain_guard.sql"), "utf8"));
    const b = await legacyUser({ roles: ["admin"] });
    await admin.updateUserById(b.id, { email: identityEmail(b.phone), email_confirm: true });
    const { data: squat2 } = await admin.createUser({ email: legacyIdentityEmail(b.phone), password: PW(), email_confirm: true });
    expect(await rolesOf(squat2.user!.id)).toEqual(["customer"]);
    expect(await rolesOf(b.id)).toEqual(["admin", "customer"]); // legitimate admin kept
    // clean the squatters so the population below is a clean live replica
    for (const id of [squat.user!.id, squat2.user!.id]) await admin.deleteUser(id);
  });

  // ------------------------------------------------- the migration itself
  it("MIGRATION: admin-only handler, dry-run first, then execute; IDs, roles, owned rows, passwords and sessions preserved", async () => {
    const customer = await legacyUser();                         // live customers have a server-set random password
    const partnerPw = PW(); const partner = await legacyUser({ password: partnerPw, roles: ["vendor"] });
    const adminPw = PW(); const adm = await legacyUser({ password: adminPw, roles: ["admin", "vendor"] });
    const pre = await (await passwordGrant(legacyIdentityEmail(partner.phone), partnerPw)).json() as { refresh_token: string };

    const nonAdmin = await (await passwordGrant(legacyIdentityEmail(partner.phone), partnerPw)).json() as { access_token: string };
    const adminTok = await (await passwordGrant(legacyIdentityEmail(adm.phone), adminPw)).json() as { access_token: string };
    const handler = createMigrateHandler({
      admin: adminApi(), legacyDomainSafe: false,
      async callerIsAdmin(bearer) {
        const r = await fetch(`${URL_}/user`, { headers: { apikey: anon, Authorization: `Bearer ${bearer}` } });
        if (r.status !== 200) return false;
        const u = await r.json() as { id: string };
        return (await db`select public.has_role(${u.id}::uuid, 'admin') v`)[0].v === true;
      },
    });
    const call = (tok: string, body: unknown) => handler(new Request("http://x", { method: "POST", body: JSON.stringify(body),
      headers: { authorization: `Bearer ${tok}`, origin: "https://admin.tklh.sa", "content-type": "application/json" } }));
    expect((await call(nonAdmin.access_token, {})).status).toBe(403);
    const legacyCount = (await db`select count(*)::int n from auth.users where email like ${"%@" + LEGACY_IDENTITY_DOMAIN}`)[0].n;
    const dry = await (await call(adminTok.access_token, {})).json() as { planned: number; conflicts: unknown[]; unconfirmed: string[] };
    // the unconfirmed identity from the earlier test is reported, never renamed (renaming would confirm it)
    expect(dry.unconfirmed).toHaveLength(1);
    expect(dry.conflicts).toEqual([]);
    expect(dry.planned).toBe(legacyCount - 1);
    expect((await db`select count(*)::int n from auth.users where email like ${"%@" + LEGACY_IDENTITY_DOMAIN}`)[0].n).toBe(legacyCount);
    const mailsBefore = mails().length;
    const ex = await (await call(adminTok.access_token, { mode: "execute", confirm: CONFIRM_FORWARD })).json() as { migrated: number; failed: unknown[]; conflicts: unknown[] };
    expect(ex.failed).toEqual([]);
    expect(ex.migrated).toBe(dry.planned);
    await new Promise((r) => setTimeout(r, 500));
    expect(mails().length).toBe(mailsBefore); // the rename sends no email

    for (const u of [customer, partner, adm]) {
      const row = (await db`select email, email_confirmed_at from auth.users where id = ${u.id}`)[0];
      expect(row.email).toBe(identityEmail(u.phone));
      expect(row.email_confirmed_at).not.toBeNull();
      expect(await owned(u.id)).toEqual(["booking", "invoice", "payment"]);
      const ident = (await db`select identity_data->>'email' e from auth.identities where user_id = ${u.id} and provider = 'email'`)[0];
      console.log("IDENTITY_ROW_EMAIL_UPDATED", ident?.e === identityEmail(u.phone));
    }
    expect(await rolesOf(adm.id)).toEqual(["admin", "customer", "vendor"]);
    expect(await rolesOf(partner.id)).toEqual(["customer", "vendor"]);
    // passwords survive the rename; the legacy address no longer signs in
    expect((await passwordGrant(identityEmail(partner.phone), partnerPw)).status).toBe(200);
    expect((await passwordGrant(identityEmail(adm.phone), adminPw)).status).toBe(200);
    expect((await passwordGrant(legacyIdentityEmail(partner.phone), partnerPw)).status).toBe(400);
    // a session from before the rename keeps working (no lockout) and refreshes to the new email
    const rr = await post("/token?grant_type=refresh_token", { refresh_token: pre.refresh_token });
    expect(rr.status).toBe(200);
    expect(claimsOf(((await rr.json()) as { access_token: string }).access_token).email).toBe(identityEmail(partner.phone));
    // idempotent re-run
    const again = await (await call(adminTok.access_token, { mode: "execute", confirm: CONFIRM_FORWARD })).json() as { planned: number };
    expect(again.planned).toBe(0);
    // display data (005): only exact synthetic shapes are rewritten
    await db.unsafe(`CREATE TABLE IF NOT EXISTS public.vendor_applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text)`);
    await db`insert into public.vendor_applications (email) values (${legacyIdentityEmail(partner.phone)}), ('owner@example.invalid'), ('x@phone.tekillah.app')`;
    await db.unsafe(readFileSync(here("../../migrations/005_identity_domain_display_data.sql"), "utf8"));
    expect((await db`select email from public.vendor_applications order by email`).map((r) => r.email))
      .toEqual([identityEmail(partner.phone), "owner@example.invalid", "x@phone.tekillah.app"].sort());
  });

  it("AFTER: recovery for a legacy address sends nothing; for the official one it is addressed to phone.tklh.sa (null MX in production)", async () => {
    const p = await legacyUser({ password: PW() });
    await runMigration(adminApi(), { execute: true });
    const before = mails().length;
    const r1 = await post("/recover", { email: legacyIdentityEmail(p.phone) });
    await new Promise((x) => setTimeout(x, 800));
    expect(r1.status).toBe(200); // generic: no account enumeration
    expect(mails().length).toBe(before);
    await post("/recover", { email: identityEmail(p.phone) });
    const m = (await waitMail(before + 1))[before];
    expect(m).toContain(`X-Rcpt: ${identityEmail(p.phone)}`);
    expect(m).not.toContain(LEGACY_IDENTITY_DOMAIN);
  });

  it("conflict: legacy + official identity for one phone -> reported, neither touched; lookup reports conflict", async () => {
    const phone = nextPhone();
    const { data: a } = await admin.createUser({ email: legacyIdentityEmail(phone), password: PW(), email_confirm: true });
    const { data: b } = await admin.createUser({ email: identityEmail(phone), password: PW(), email_confirm: true });
    const r = await runMigration(adminApi(), { execute: true });
    expect(r.conflicts).toContainEqual({ phoneUserIds: [a.user!.id, b.user!.id].sort((x, y) => (x === a.user!.id ? -1 : y === a.user!.id ? 1 : 0)) });
    expect((await db`select email from auth.users where id = ${a.user!.id}`)[0].email).toBe(legacyIdentityEmail(phone));
    expect((await findPhoneIdentity(admin, phone)).kind).toBe("conflict");
    expect((await db.unsafe(`select public.otp_v2_account_for_phone('${phone}') v`))[0].v).toBeNull();
    await admin.deleteUser(b.user!.id); // resolve for later tests
  });

  it("concurrency: rename racing customer code sign-ins and partner logins -> one identity per phone, same user IDs", async () => {
    const users = await Promise.all(Array.from({ length: 8 }, () => legacyUser({ password: "Shared1234x" })));
    const d = deps();
    const challenges: { challengeId: string }[] = [];
    for (const u of users) challenges.push(await startChallenge(d, u.phone, "signin", net()) as { challengeId: string });
    const signIn = (email: string, password: string) => passwordGrant(email, password).then((r) => ({ error: r.status === 200 ? null : { status: r.status } }));
    const [mig, ...rest] = await Promise.all([
      runMigration(adminApi(), { execute: true }),
      ...users.map((u, i) => customerSignIn(d, { challengeId: challenges[i].challengeId, phone: u.phone, code: d.sms.codes.get(u.phone)!, displayName: null, contactEmail: null, net: net() })),
      ...users.map((u) => signInPhonePasswordDual(signIn, u.phone, "Shared1234x", { legacyFallback: true })),
    ]);
    expect(mig.failed).toEqual([]);
    const signIns = rest.slice(0, users.length) as { kind: string }[];
    const logins = rest.slice(users.length) as { error: unknown }[];
    expect(signIns.every((s) => s.kind === "ok")).toBe(true);
    expect(logins.every((l) => l.error === null)).toBe(true);
    for (const u of users) {
      const rows = await db`select id from auth.users where email in (${identityEmail(u.phone)}, ${legacyIdentityEmail(u.phone)})`;
      expect(rows.map((r) => r.id)).toEqual([u.id]);
    }
  });

  it("after the rename: customer code sign-in and partner code reset bind the SAME account; admin keeps admin", async () => {
    const pw = PW(); const u = await legacyUser({ password: pw, roles: ["admin"] });
    await runMigration(adminApi(), { execute: true });
    const d = deps();
    const s = await startChallenge(d, u.phone, "signin", net()) as { challengeId: string };
    expect((await db`select account_id from public.phone_otp_challenges where id = ${s.challengeId}`)[0].account_id).toBe(u.id);
    expect((await customerSignIn(d, { challengeId: s.challengeId, phone: u.phone, code: d.sms.codes.get(u.phone)!, displayName: null, contactEmail: null, net: net() })).kind).toBe("ok");
    await db`update public.phone_otp_challenges set created_at = created_at - interval '61 seconds' where phone = ${u.phone}`;
    const r = await startChallenge(d, u.phone, "reset", net()) as { challengeId: string };
    const newPw = PW();
    expect((await partnerReset(d, { challengeId: r.challengeId, phone: u.phone, code: d.sms.codes.get(u.phone)!, password: newPw, net: net() })).kind).toBe("ok");
    const t = await (await passwordGrant(identityEmail(u.phone), newPw)).json() as { user: { id: string } };
    expect(t.user.id).toBe(u.id);
    expect(await rolesOf(u.id)).toContain("admin");
    const c = new GoTrueClient({ url: URL_, headers: { apikey: anon }, autoRefreshToken: false, persistSession: false });
    const dual = await signInPhonePasswordDual((e, p) => c.signInWithPassword({ email: e, password: p }), u.phone, newPw, { legacyFallback: true });
    expect(dual.error).toBeNull();
    expect(dual.data.user?.id).toBe(u.id);
  });

  it("rollback: refused without the legacy-domain assertion; with it, emails return and logins work; forward again", async () => {
    const pw = PW(); const u = await legacyUser({ password: pw });
    await runMigration(adminApi(), { execute: true });
    await expect(runMigration(adminApi(), { execute: true, direction: "rollback" })).rejects.toThrow(/rollback_refused/);
    const back = await runMigration(adminApi(), { execute: true, direction: "rollback", legacyDomainControlledWithNullMx: true });
    expect(back.failed).toEqual([]);
    expect((await db`select email from auth.users where id = ${u.id}`)[0].email).toBe(legacyIdentityEmail(u.phone));
    expect((await passwordGrant(legacyIdentityEmail(u.phone), pw)).status).toBe(200);
    const fwd = await runMigration(adminApi(), { execute: true });
    expect(fwd.failed).toEqual([]);
    expect((await db`select count(*)::int n from auth.users where email like ${"%@" + LEGACY_IDENTITY_DOMAIN} and email_confirmed_at is not null`)[0].n).toBe(0);
    expect((await db`select count(*)::int n from auth.users where email like ${"%@" + IDENTITY_DOMAIN}`)[0].n).toBeGreaterThan(0);
  });
});

describe.runIf(!enabled)("P0 identity domain e2e", () => {
  it("is BLOCKED: no local auth server / mail sink (MAIL_* unset)", () => { expect(enabled).toBe(false); });
});
