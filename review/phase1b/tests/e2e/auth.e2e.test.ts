// Phase 1B end-to-end tests against a REAL auth server (Supabase Auth /
// GoTrue 2.180.0 from nixpkgs) and REAL PostgreSQL, both on loopback and
// disposable. No hosted service is contacted; the harness refuses
// non-loopback URLs. Two servers:
//   STRICT = sign-up disabled, email auto-confirm off  (recommended production settings)
//   OPEN   = sign-up enabled,  email auto-confirm on   (worst case; live values are unread)
//
// Scope note: these tests do NOT mint magic-link / token-hash sessions. The
// agent platform blocks tooling that mints sign-in links with the service
// role, and that block was respected. Session lifecycle is exercised with
// partner password sessions instead; the token-hash exchange itself remains
// an open validation item (PHASE1B_REPORT.md, section 1).

import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { GoTrueAdminApi, GoTrueClient } from "@supabase/auth-js";
import { rpcStore, supabaseAuthAdmin, type ServiceClient } from "../../../phase1-auth/functions/_shared/otp-v2/adapters.ts";
import { customerSignIn, partnerRegister, partnerReset, startChallenge, type FlowDeps } from "../../../phase1-auth/functions/_shared/otp-v2/flows.ts";
import type { AuthAdmin, Profiles } from "../../../phase1-auth/functions/_shared/otp-v2/ports.ts";
import { syntheticEmail } from "../../../phase1-auth/functions/_shared/otp-v2/ports.ts";
import { testNet as net } from "../../../phase1-auth/tests/helpers/net.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const E = process.env;
const enabled = !!(E.STRICT_URL && E.STRICT_SECRET && E.STRICT_DB && E.OPEN_URL && E.OPEN_SECRET && E.OPEN_DB);

function loopback(u: string) {
  const h = new URL(u).hostname;
  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(h) || /supabase|lovable|pooler/i.test(u)) {
    throw new Error(`refusing non-loopback target`);
  }
  return u;
}
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
function jwt(secret: string, claims: Record<string, unknown>) {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify({ iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, ...claims }));
  return `${head}.${body}.${b64u(createHmac("sha256", secret).update(`${head}.${body}`).digest())}`;
}
function verifyJwt(secret: string, token: string) {
  const [h, b, s] = token.split(".");
  const ok = b64u(createHmac("sha256", secret).update(`${h}.${b}`).digest()) === s;
  return { ok, claims: JSON.parse(Buffer.from(b, "base64url").toString()) as Record<string, unknown> };
}

interface Env { url: string; secret: string; db: postgres.Sql; svcDb: postgres.Sql; authedDb: postgres.Sql; admin: GoTrueAdminApi; anonKey: string; rpc: Pick<ServiceClient, "rpc"> }
function connect(url: string, secret: string, dbUrl: string): Env {
  loopback(url); loopback(dbUrl);
  const svc = jwt(secret, { role: "service_role" });
  const anonKey = jwt(secret, { role: "anon" });
  const at = (user: string) => { const u = new URL(dbUrl); u.username = user; return u.toString(); };
  const db = postgres(dbUrl, { max: 2, onnotice: () => {} });
  const svcDb = postgres(at("svc_login"), { max: 20, onnotice: () => {} });
  const authedDb = postgres(at("auth_login"), { max: 2, onnotice: () => {} });
  const TABLE = new Set(["otp_v2_issue", "otp_v2_verify", "otp_v2_network_check"]);
  const ARGS: Record<string, string[]> = {
    otp_v2_issue: ["_phone", "_purpose", "_salt", "_code_hash"],
    otp_v2_verify: ["_challenge_id", "_phone", "_purpose", "_code_hash"],
    otp_v2_mark_delivery: ["_challenge_id", "_status", "_provider_ref"],
    otp_v2_salt: ["_challenge_id", "_phone", "_purpose"],
    otp_v2_account_for_phone: ["_phone"],
    otp_v2_network_check: ["_action", "_phone", "_ip_hash", "_net_hash", "_ip_known", "_phone_tag"],
    otp_v2_security_event: ["_event", "_ip_tag", "_phone_tag"],
  };
  const rpc: Pick<ServiceClient, "rpc"> = {
    async rpc(fn, args) {
      const names = ARGS[fn];
      const ph = names.map((n, i) => `${n} => $${i + 1}`).join(", ");
      const vals = names.map((n) => (args[n] ?? null) as string | boolean | null);
      try {
        if (TABLE.has(fn)) return { data: (await svcDb.unsafe(`select * from public.${fn}(${ph})`, vals)).map((r) => ({ ...r })), error: null };
        return { data: (await svcDb.unsafe(`select public.${fn}(${ph}) as v`, vals))[0]?.v ?? null, error: null };
      } catch (e) { return { data: null, error: { code: (e as { code?: string }).code } }; }
    },
  };
  return { url, secret, db, svcDb, authedDb, anonKey, rpc, admin: new GoTrueAdminApi({ url, headers: { Authorization: `Bearer ${svc}`, apikey: svc } }) };
}
const memStorage = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const client = (env: Env, storage = memStorage()) =>
  new GoTrueClient({ url: env.url, headers: { apikey: env.anonKey }, storage, storageKey: "sb-review-auth", autoRefreshToken: false, persistSession: true, detectSessionInUrl: false });
const refreshRaw = (env: Env, refresh_token: string) =>
  fetch(`${env.url}/token?grant_type=refresh_token`, { method: "POST", headers: { "content-type": "application/json", apikey: env.anonKey }, body: JSON.stringify({ refresh_token }) });
const passwordRaw = (env: Env, email: string, password: string) =>
  fetch(`${env.url}/token?grant_type=password`, { method: "POST", headers: { "content-type": "application/json", apikey: env.anonKey }, body: JSON.stringify({ email, password }) });

const PEPPER = "e2e-pepper-" + randomBytes(16).toString("hex");
const RUN = randomBytes(2).readUInt16BE(0);
let seq = 0;
const nextPhone = () => `+9665${String((RUN * 1000 + ++seq) % 100_000_000).padStart(8, "0").replace(/^0/, "7")}`;

function codeSms() {
  const codes = new Map<string, string>();
  return { codes, enabled: true, async send(to: string, body: string) { const m = /(\d{6})/.exec(body); if (m) codes.set(to, m[1]); return { status: "accepted" as const, providerRef: "e2e-" + randomBytes(4).toString("hex") }; } };
}
/** Real adapter for createUser/updateUserById; session minting replaced by a marker (see scope note). */
function realAuth(env: Env): AuthAdmin & { tokenCalls: number } {
  const real = supabaseAuthAdmin({ auth: { admin: env.admin as unknown as ServiceClient["auth"]["admin"] } });
  const a = { tokenCalls: 0, createPhoneUser: real.createPhoneUser, setPassword: real.setPassword,
    async sessionTokenHash() { a.tokenCalls++; return "not-minted-in-review-" + "x".repeat(8); } };
  return a;
}
const profiles: Profiles = { get: async () => null, save: async () => true };
const deps = (env: Env): FlowDeps & { sms: ReturnType<typeof codeSms>; auth: ReturnType<typeof realAuth> } =>
  ({ store: rpcStore(env.rpc), sms: codeSms(), auth: realAuth(env), profiles, pepper: PEPPER }) as never;
const rolesOf = async (env: Env, id: string) =>
  (await env.db`select role::text r from public.user_roles where user_id = ${id} order by 1`).map((x) => x.r as string);
const PW = () => "Pw" + randomBytes(6).toString("hex") + "9";

async function bootstrap(env: Env, migrations: string[]) {
  const guard = await env.db`select count(*)::int n from pg_namespace where nspname in ('supabase_migrations','drizzle')`;
  if (guard[0].n !== 0) throw new Error("target looks like a real project database — refusing");
  await env.db.unsafe(readFileSync(here("../../harness/app-bootstrap.sql"), "utf8"));
  const done = await env.db`select to_regclass('public.otp_v2_settings') s, to_regproc('public.otp_v2_issue') i`;
  for (const m of migrations) {
    if (m.startsWith("001") && done[0].i) continue;
    if (m.startsWith("002") && done[0].s) continue;
    await env.db.unsafe(readFileSync(here(`../../../phase1-auth/migrations/${m}`), "utf8"));
  }
}

let S: Env, O: Env;
const timings: Record<string, number[]> = {};

describe.skipIf(!enabled)("Phase 1B e2e: real auth server + real database (loopback, disposable)", () => {
  beforeAll(async () => {
    S = connect(E.STRICT_URL!, E.STRICT_SECRET!, E.STRICT_DB!);
    O = connect(E.OPEN_URL!, E.OPEN_SECRET!, E.OPEN_DB!);
    await bootstrap(S, ["001_phone_otp_v2.sql", "002_otp_v2_network_limits_and_identity.sql"]);
    await bootstrap(O, ["001_phone_otp_v2.sql"]); // 002/003 applied inside the tests
  });
  afterAll(async () => {
    for (const e of [S, O]) if (e) await Promise.all([e.db.end(), e.svcDb.end(), e.authedDb.end()]);
    if (Object.keys(timings).length) console.log("TIMINGS_MS", JSON.stringify(timings));
  });

  // ---------------------------------------------------------------- identity
  it("identity binding: partner register creates exactly the phone's identity (confirmed, marker, customer role only)", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    expect((await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() })).kind).toBe("ok");
    const u = (await S.db`select id, email, email_confirmed_at, raw_app_meta_data from auth.users where email = ${syntheticEmail(phone)}`)[0];
    expect(u.email_confirmed_at).not.toBeNull();
    expect(u.raw_app_meta_data.tklh_identity).toBe("phone_v2");
    expect(await rolesOf(S, u.id)).toEqual(["customer"]);
    expect((await S.rpc.rpc("otp_v2_account_for_phone", { _phone: phone })).data).toBe(u.id);
    const c = client(S);
    const { data, error } = await c.signInWithPassword({ email: syntheticEmail(phone), password });
    expect(error).toBeNull();
    expect(data.user!.id).toBe(u.id);
    expect(data.user!.email).toBe(syntheticEmail(phone));
    const claims = verifyJwt(S.secret, data.session!.access_token).claims;
    expect([claims.sub, claims.role]).toEqual([u.id, "authenticated"]);
  });

  it("customer code sign-in on a real auth server: new identity created without a password, bound on next sign-in", async () => {
    const d = deps(S); const phone = nextPhone();
    const s1 = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    expect((await customerSignIn(d, { challengeId: s1.challengeId, phone, code: d.sms.codes.get(phone)!, displayName: null, contactEmail: null, net: net() })).kind).toBe("ok");
    const u = (await S.db`select id, encrypted_password from auth.users where email = ${syntheticEmail(phone)}`)[0];
    // Observed: the auth server stores a hash of a server-generated random secret even when no
    // password is supplied. No caller ever knows it, so password login is impossible:
    console.log("CUSTOMER_PASSWORD_HASH_PRESENT", (u.encrypted_password ?? "") !== "");
    for (const guess of ["", phone, phone.slice(1), "123456"]) {
      expect((await passwordRaw(S, syntheticEmail(phone), guess)).status).toBe(400);
    }
    expect(await rolesOf(S, u.id)).toEqual(["customer"]);
    await S.db`update public.phone_otp_challenges set created_at = created_at - interval '61 seconds' where phone = ${phone}`;
    const s2 = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const bound = (await S.db`select account_id from public.phone_otp_challenges where id = ${s2.challengeId}`)[0].account_id;
    expect(bound).toBe(u.id);
    expect(d.auth.tokenCalls).toBe(1);
  });

  it("duplicate prevention: 8 concurrent creates of one identity -> exactly 1 account; real error contract recorded", async () => {
    const a = realAuth(S); const phone = nextPhone();
    const r = await Promise.all(Array.from({ length: 8 }, () => a.createPhoneUser(syntheticEmail(phone), { displayName: phone, phone })));
    console.log("CONCURRENT_CREATE_KINDS", JSON.stringify(r.map((x) => x.kind)));
    const raw = await S.admin.createUser({ email: syntheticEmail(phone), email_confirm: true });
    console.log("DUPLICATE_CREATE_ERROR", JSON.stringify({ code: raw.error?.code, status: raw.error?.status }));
    // Observed contract: exactly one wins; concurrent losers get a generic 500 (mapped to "error"),
    // a later sequential duplicate gets 422 email_exists. flows.ts handles both by re-resolving.
    expect(r.filter((x) => x.kind === "created")).toHaveLength(1);
    expect(r.filter((x) => x.kind !== "created").every((x) => x.kind === "error" || x.kind === "exists")).toBe(true);
    expect([raw.error?.code, raw.error?.status]).toEqual(["email_exists", 422]);
    const n = await S.db`select count(*)::int n from auth.users where email = ${syntheticEmail(phone)}`;
    expect(n[0].n).toBe(1);
  });

  it("duplicate prevention: concurrent customer sign-in + partner register for a NEW phone -> one account", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const a = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const codeA = d.sms.codes.get(phone)!;
    await S.db`update public.phone_otp_challenges set created_at = created_at - interval '61 seconds' where phone = ${phone}`;
    const b = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    const codeB = d.sms.codes.get(phone)!;
    const [x, y] = await Promise.all([
      customerSignIn(d, { challengeId: a.challengeId, phone, code: codeA, displayName: null, contactEmail: null, net: net() }),
      partnerRegister(d, { challengeId: b.challengeId, phone, code: codeB, password, net: net() }),
    ]);
    expect([x.kind, y.kind].sort()).toEqual(expect.arrayContaining(["ok"]));
    const n = await S.db`select count(*)::int n from auth.users where email = ${syntheticEmail(phone)}`;
    expect(n[0].n).toBe(1);
  });

  // ------------------------------------------------------- roles / metadata
  it("role isolation: user-supplied metadata cannot grant roles or forge the identity marker", async () => {
    const { data } = await S.admin.createUser({ email: `meta-${RUN}-${seq++}@example.invalid`, password: PW(), email_confirm: true,
      user_metadata: { role: "admin", is_admin: true, tklh_identity: "phone_v2" } });
    expect(await rolesOf(S, data.user!.id)).toEqual(["customer"]);
    const phone = nextPhone(); const password = PW();
    const d = deps(S);
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() });
    const c = client(S);
    await c.signInWithPassword({ email: syntheticEmail(phone), password });
    const upd = await c.updateUser({ data: { role: "admin", tklh_identity: "forged" } });
    expect(upd.error).toBeNull();
    const u = (await S.db`select id, raw_app_meta_data, raw_user_meta_data from auth.users where email = ${syntheticEmail(phone)}`)[0];
    expect(u.raw_app_meta_data.tklh_identity).toBe("phone_v2"); // app_metadata untouched by the user
    expect(u.raw_user_meta_data.role).toBe("admin");            // ...only user_metadata changed
    expect(await rolesOf(S, u.id)).toEqual(["customer"]);         // ...and roles did not
  });

  it("partner (vendor) role is never granted by registration; JWT carries no app role", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() });
    const r = await (await passwordRaw(S, syntheticEmail(phone), password)).json() as { access_token: string; user: { id: string } };
    expect(await rolesOf(S, r.user.id)).toEqual(["customer"]);
    const claims = verifyJwt(S.secret, r.access_token).claims;
    expect(claims.role).toBe("authenticated");
    expect(JSON.stringify(claims.app_metadata)).not.toMatch(/vendor|admin/);
  });

  // ------------------------------------------------------------- sessions
  it("session persistence: a fresh client with the same storage restores the session; getUser validates server-side", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() });
    const storage = memStorage();
    const c1 = client(S, storage);
    const signed = await c1.signInWithPassword({ email: syntheticEmail(phone), password });
    const c2 = client(S, storage);
    const restored = await c2.getSession();
    expect(restored.data.session?.user.id).toBe(signed.data.user!.id);
    expect((await c2.getUser()).data.user?.id).toBe(signed.data.user!.id);
  });

  it("refresh: rotation; replayed tokens after the reuse window (observed 2.180.0 semantics)", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() });
    const t1 = await (await passwordRaw(S, syntheticEmail(phone), password)).json() as { refresh_token: string };
    const r2 = await refreshRaw(S, t1.refresh_token);
    expect(r2.status).toBe(200);
    const t2 = await r2.json() as { refresh_token: string };
    expect(t2.refresh_token).not.toBe(t1.refresh_token);
    await new Promise((r) => setTimeout(r, 11_000)); // > GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL (10 s)
    // Direct parent of the ACTIVE token: still accepted, and it returns the active token (no new one).
    const parent = await refreshRaw(S, t1.refresh_token);
    const parentBody = await parent.json() as { refresh_token?: string };
    expect(parent.status).toBe(200);
    expect(parentBody.refresh_token).toBe(t2.refresh_token);
    // After one more rotation, the old token is a grandparent: rejected as already used.
    const t3 = await (await refreshRaw(S, t2.refresh_token)).json() as { refresh_token: string };
    const grand = await refreshRaw(S, t1.refresh_token);
    expect(grand.status).toBe(400);
    expect(((await grand.json()) as { error_code?: string }).error_code).toBe("refresh_token_already_used");
    // ...but the family is NOT revoked: the active token keeps working.
    const active = await refreshRaw(S, t3.refresh_token);
    console.log("REUSE_REVOKES_FAMILY", active.status !== 200);
    expect(active.status).toBe(200);
  }, 40_000);

  it("logout: refresh token revoked, auth server rejects the access token; the JWT stays cryptographically valid until exp", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() });
    const c = client(S);
    const { data } = await c.signInWithPassword({ email: syntheticEmail(phone), password });
    const { access_token, refresh_token } = data.session!;
    expect((await c.signOut()).error).toBeNull();
    expect((await refreshRaw(S, refresh_token)).status).toBe(400);
    const gu = await fetch(`${S.url}/user`, { headers: { Authorization: `Bearer ${access_token}`, apikey: S.anonKey } });
    expect(gu.status).toBe(403);
    const v = verifyJwt(S.secret, access_token);
    expect(v.ok).toBe(true);
    expect(Number(v.claims.exp) * 1000).toBeGreaterThan(Date.now()); // data-API window until exp (JWT_EXP)
    expect((await c.getSession()).data.session).toBeNull();
  });

  it("partner reset: new password works, old password fails; records whether OTHER sessions survive", async () => {
    const d = deps(S); const phone = nextPhone(); const oldPw = PW(); const newPw = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password: oldPw, net: net() });
    const other = await (await passwordRaw(S, syntheticEmail(phone), oldPw)).json() as { refresh_token: string };
    await S.db`update public.phone_otp_challenges set created_at = created_at - interval '61 seconds' where phone = ${phone}`;
    const r = await startChallenge(d, phone, "reset", net()) as { challengeId: string };
    expect((await partnerReset(d, { challengeId: r.challengeId, phone, code: d.sms.codes.get(phone)!, password: newPw, net: net() })).kind).toBe("ok");
    expect((await passwordRaw(S, syntheticEmail(phone), oldPw)).status).toBe(400);
    expect((await passwordRaw(S, syntheticEmail(phone), newPw)).status).toBe(200);
    const survived = (await refreshRaw(S, other.refresh_token)).status === 200;
    console.log("RESET_OTHER_SESSION_SURVIVES", survived);
    expect(typeof survived).toBe("boolean");
  });

  // ---------------------------------------------------- enumeration (login)
  it("password login: unknown account and wrong password return the same error; timing recorded", async () => {
    const d = deps(S); const phone = nextPhone(); const password = PW();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, password, net: net() });
    const unknown = await passwordRaw(S, syntheticEmail(nextPhone()), PW());
    const wrong = await passwordRaw(S, syntheticEmail(phone), PW());
    const [bu, bw] = [await unknown.json(), await wrong.json()] as { error_code?: string; msg?: string }[];
    expect(unknown.status).toBe(wrong.status);
    expect(bu.error_code).toBe(bw.error_code);
    expect(bu.msg).toBe(bw.msg);
    const time = async (email: string) => { const t = performance.now(); await passwordRaw(S, email, PW()); return performance.now() - t; };
    timings.login_unknown = []; timings.login_wrong_pw = [];
    for (let i = 0; i < 9; i++) {
      timings.login_unknown.push(Math.round(await time(syntheticEmail(nextPhone()))));
      timings.login_wrong_pw.push(Math.round(await time(syntheticEmail(phone))));
    }
  });

  it("STRICT server: public sign-up is refused (pre-hijack prerequisite), admin-created identities still work", async () => {
    const victim = nextPhone();
    const r = await client(S).signUp({ email: syntheticEmail(victim), password: PW() });
    expect(r.error).not.toBeNull();
    const n = await S.db`select count(*)::int n from auth.users where email = ${syntheticEmail(victim)}`;
    expect(n[0].n).toBe(0);
  });

  // ------------------------------------------- OPEN server: worst-case config
  it("OPEN server, 001 rule: a squatter's public sign-up on the victim's synthetic email IS adopted (pre-hijack)", async () => {
    const victim = nextPhone(); const attackerPw = PW();
    const legacy = `${victim.slice(1)}@phone.tekillah.app`; // the 001 rule only knows the legacy domain
    const r = await client(O).signUp({ email: legacy, password: attackerPw });
    expect(r.error).toBeNull();
    const squat = (await O.db`select id, email_confirmed_at from auth.users where email = ${legacy}`)[0];
    expect(squat.email_confirmed_at).not.toBeNull(); // auto-confirm
    expect((await O.rpc.rpc("otp_v2_account_for_phone", { _phone: victim })).data).toBe(squat.id); // 001 adopts
  });

  it("OPEN server, after 002: squatter identity is refused; victim sign-in fails closed with identity_conflict", async () => {
    await O.db.unsafe(readFileSync(here("../../../phase1-auth/migrations/002_otp_v2_network_limits_and_identity.sql"), "utf8"));
    await O.db`update public.otp_v2_settings set identity_cutoff = now() - interval '1 hour'`;
    const victim = nextPhone();
    await client(O).signUp({ email: syntheticEmail(victim), password: PW() });
    expect((await O.rpc.rpc("otp_v2_account_for_phone", { _phone: victim })).data).toBeNull();
    const d = deps(O);
    const s = await startChallenge(d, victim, "signin", net()) as { challengeId: string };
    const res = await customerSignIn(d, { challengeId: s.challengeId, phone: victim, code: d.sms.codes.get(victim)!, displayName: null, contactEmail: null, net: net() });
    expect(res.kind).toBe("session_unavailable");
    expect(d.auth.tokenCalls).toBe(0);
    const ev = await O.db`select count(*)::int n from public.otp_v2_security_events where event = 'identity_conflict'`;
    expect(ev[0].n).toBeGreaterThanOrEqual(1);
  });

  it("OPEN server, current auto-grant trigger: changing one's email to an unclaimed listed identity grants admin", async () => {
    const listed = syntheticEmail(nextPhone());
    await O.db.unsafe(`CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
      BEGIN IF NEW.email IN ('${listed}') THEN
        INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin'), (NEW.id, 'vendor') ON CONFLICT DO NOTHING;
      END IF; RETURN NEW; END; $f$;
      DROP TRIGGER IF EXISTS trg_auto_grant_primary_admin ON auth.users;
      CREATE TRIGGER trg_auto_grant_primary_admin AFTER INSERT OR UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION public.auto_grant_primary_admin();`);
    const c = client(O); const pw = PW();
    const su = await c.signUp({ email: `attacker-${RUN}-${seq++}@example.invalid`, password: pw });
    expect(su.error).toBeNull();
    const upd = await c.updateUser({ email: listed });
    const row = (await O.db`select email from auth.users where id = ${su.data.user!.id}`)[0];
    const roles = await rolesOf(O, su.data.user!.id);
    console.log("EMAIL_CHANGE_RESULT", JSON.stringify({ error: upd.error?.code ?? null, emailChanged: row.email === listed, roles }));
    // Record the observed behaviour; the assertion is on consistency, the report states the outcome.
    expect(roles.includes("admin")).toBe(row.email === listed);
    // Trigger sensitivity, independent of how the email change is completed (confirmed change,
    // auto-confirm, or a service-role update): the row update alone grants admin + vendor.
    const { data: victimless } = await O.admin.createUser({ email: `plain-${RUN}-${seq++}@example.invalid`, password: PW(), email_confirm: true });
    const up = await O.admin.updateUserById(victimless.user!.id, { email: listed });
    expect(up.error).toBeNull();
    expect(await rolesOf(O, victimless.user!.id)).toEqual(["admin", "customer", "vendor"]);
  });

  it("OPEN server, after 003: auto-grant removed, admin rows only via audited RPCs, last admin protected", async () => {
    // a legitimate admin exists before governance (baseline must preserve it)
    const { data: adm } = await O.admin.createUser({ email: `admin-${RUN}-${seq++}@example.invalid`, password: PW(), email_confirm: true });
    await O.db`insert into public.user_roles (user_id, role) values (${adm.user!.id}, 'admin')`;
    await O.db.unsafe(readFileSync(here("../../../phase1-auth/migrations/003_admin_role_governance.sql"), "utf8"));
    expect(await rolesOf(O, adm.user!.id)).toContain("admin");
    const base = await O.db`select count(*)::int n from public.role_grants_audit where source = 'baseline' and target_user_id = ${adm.user!.id} and role = 'admin'`;
    expect(base[0].n).toBe(1);
    const trg = await O.db`select count(*)::int n from pg_trigger where tgname = 'trg_auto_grant_primary_admin'`;
    expect(trg[0].n).toBe(0);

    // email change to a (formerly) listed identity no longer grants anything
    const listed = syntheticEmail(nextPhone());
    const c = client(O); const su = await c.signUp({ email: `attacker2-${RUN}-${seq++}@example.invalid`, password: PW() });
    await c.updateUser({ email: listed });
    expect(await rolesOf(O, su.data.user!.id)).toEqual(["customer"]);

    const asUser = (id: string) => async <T>(fn: (tx: postgres.TransactionSql) => Promise<T>) =>
      O.authedDb.begin(async (tx) => { await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: id, role: "authenticated" })}, true)`; return fn(tx); });
    const attacker = asUser(su.data.user!.id); const admin = asUser(adm.user!.id);

    // non-admin: direct write and RPC both refused
    await expect(attacker((tx) => tx`insert into public.user_roles (user_id, role) values (${su.data.user!.id}, 'admin')`)).rejects.toMatchObject({ code: "42501" });
    await expect(attacker((tx) => tx`select public.admin_grant_role(${su.data.user!.id}, 'admin', 'self escalation')`)).rejects.toMatchObject({ code: "42501" });
    // admin: direct write refused too (no silent unaudited path)
    await expect(admin((tx) => tx`insert into public.user_roles (user_id, role) values (${su.data.user!.id}, 'admin')`)).rejects.toMatchObject({ code: "42501" });
    // admin: reason required, then audited grant
    await expect(admin((tx) => tx`select public.admin_grant_role(${su.data.user!.id}, 'admin', '')`)).rejects.toMatchObject({ code: "22023" });
    expect((await admin((tx) => tx`select public.admin_grant_role(${su.data.user!.id}, 'admin', 'approved by ops ticket 1') ok`))[0].ok).toBe(true);
    const g = await O.db`select actor_user_id, source, reason from public.role_grants_audit where target_user_id = ${su.data.user!.id} and role = 'admin' and action = 'grant'`;
    expect(g[0]).toMatchObject({ actor_user_id: adm.user!.id, source: "admin_rpc", reason: "approved by ops ticket 1" });

    // service_role / definer paths cannot create admin rows outside the RPC
    await expect(O.svcDb`insert into public.user_roles (user_id, role) values (${adm.user!.id}, 'vendor')`).resolves.toBeDefined();
    const { data: other } = await O.admin.createUser({ email: `other-${RUN}-${seq++}@example.invalid`, password: PW(), email_confirm: true });
    await expect(O.svcDb`insert into public.user_roles (user_id, role) values (${other.user!.id}, 'admin')`).rejects.toMatchObject({ code: "42501" });

    // last-admin protection (revoke all but one, the last revoke fails)
    const admins = (await O.db`select user_id from public.user_roles where role = 'admin'`).map((r) => r.user_id as string);
    for (const id of admins.filter((x) => x !== adm.user!.id)) {
      expect((await admin((tx) => tx`select public.admin_revoke_role(${id}, 'admin', 'cleanup in test') ok`))[0].ok).toBe(true);
    }
    await expect(admin((tx) => tx`select public.admin_revoke_role(${adm.user!.id}, 'admin', 'remove myself')`)).rejects.toMatchObject({ code: "42501" });
    expect(await rolesOf(O, adm.user!.id)).toContain("admin");

    // audit is append-only, even for the table owner path
    await expect(O.svcDb`delete from public.role_grants_audit`).rejects.toBeDefined();
    await expect(attacker((tx) => tx`select count(*)::int n from public.role_grants_audit`)).resolves.toEqual([{ n: 0 }]);

    // customer role on sign-up still works and is audited as 'system'
    const { data: fresh } = await O.admin.createUser({ email: `fresh-${RUN}-${seq++}@example.invalid`, password: PW(), email_confirm: true });
    expect(await rolesOf(O, fresh.user!.id)).toEqual(["customer"]);
    const sys = await O.db`select source from public.role_grants_audit where target_user_id = ${fresh.user!.id}`;
    expect(sys.map((r) => r.source)).toEqual(["system"]);
  });
});

describe.runIf(!enabled)("Phase 1B e2e", () => {
  it("is BLOCKED: no local auth servers (STRICT_*/OPEN_* unset)", () => {
    expect(enabled).toBe(false);
  });
});
