// Integration harness: creates a throwaway database on an ISOLATED local
// PostgreSQL, applies bootstrap.sql + the candidate migration, and exposes a
// supabase-like `rpc()` shim so the REAL candidate store/flows run against
// the REAL SQL. Refuses to touch anything that is not loopback / is Supabase.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import type { ServiceClient } from "../functions/_shared/otp-v2/adapters.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export function assertIsolated(url: string | undefined): URL {
  if (!url) throw new Error("REVIEW_DB_URL not set: integration tests are BLOCKED (no isolated database)");
  const u = new URL(url);
  if (!["127.0.0.1", "localhost", "[::1]", "::1"].includes(u.hostname)) {
    throw new Error("REVIEW_DB_URL must be a loopback address");
  }
  if (/supabase|pooler|lovable/i.test(url)) throw new Error("REVIEW_DB_URL looks like a hosted database");
  return u;
}

export interface Harness {
  admin: postgres.Sql;      // superuser on the throwaway DB (setup / assertions only)
  svc: postgres.Sql;        // session role = service_role (what edge functions use)
  anon: postgres.Sql;
  authed: postgres.Sql;
  client: Pick<ServiceClient, "rpc">;
  dbName: string;
  close(): Promise<void>;
}

const TABLE_FNS = new Set(["otp_v2_issue", "otp_v2_verify", "otp_v2_network_check"]);
const ARGS: Record<string, string[]> = {
  otp_v2_issue: ["_phone", "_purpose", "_salt", "_code_hash"],
  otp_v2_verify: ["_challenge_id", "_phone", "_purpose", "_code_hash"],
  otp_v2_mark_delivery: ["_challenge_id", "_status", "_provider_ref"],
  otp_v2_salt: ["_challenge_id", "_phone", "_purpose"],
  otp_v2_account_for_phone: ["_phone"],
  otp_v2_network_check: ["_action", "_phone", "_ip_hash", "_net_hash", "_ip_known", "_phone_tag"],
  otp_v2_security_event: ["_event", "_ip_tag", "_phone_tag"],
};

export async function createHarness(): Promise<Harness> {
  const base = assertIsolated(process.env.REVIEW_DB_URL);
  const root = postgres(base.toString(), { max: 1, onnotice: () => {} });
  const guard = await root`select to_regclass('supabase_migrations.schema_migrations') as m, to_regclass('drizzle.__drizzle_migrations') as d`;
  if (guard[0].m || guard[0].d) { await root.end(); throw new Error("Target server looks like a real project database — refusing"); }

  const dbName = `otp_review_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await root.unsafe(`create database ${dbName}`);
  await root.end();

  const at = (user?: string) => {
    const u = new URL(base.toString());
    u.pathname = `/${dbName}`;
    if (user) { u.username = user; u.password = ""; }
    return u.toString();
  };
  const admin = postgres(at(), { max: 2, onnotice: () => {} });
  await admin.unsafe(readFileSync(here("./bootstrap.sql"), "utf8"));
  await admin.unsafe(readFileSync(here("../migrations/001_phone_otp_v2.sql"), "utf8"));
  if (process.env.REVIEW_SKIP_002 !== "1") {
    await admin.unsafe(readFileSync(here("../migrations/002_otp_v2_network_limits_and_identity.sql"), "utf8"));
  }

  const svc = postgres(at("svc_login"), { max: 24, onnotice: () => {} });
  const anon = postgres(at("anon_login"), { max: 1, onnotice: () => {} });
  const authed = postgres(at("auth_login"), { max: 1, onnotice: () => {} });

  const client: Pick<ServiceClient, "rpc"> = {
    async rpc(fn, args) {
      const names = ARGS[fn];
      if (!names) return { data: null, error: { code: "PGRST202" } };
      const placeholders = names.map((n, i) => `${n} => $${i + 1}`).join(", ");
      const values = names.map((n) => (args[n] ?? null) as string | boolean | null);
      try {
        if (TABLE_FNS.has(fn)) {
          const rows = await svc.unsafe(`select * from public.${fn}(${placeholders})`, values);
          return { data: rows.map((r) => ({ ...r })), error: null };
        }
        const rows = await svc.unsafe(`select public.${fn}(${placeholders}) as v`, values);
        return { data: rows[0]?.v ?? null, error: null };
      } catch (e) {
        return { data: null, error: { code: (e as { code?: string }).code ?? "unknown" } };
      }
    },
  };

  return {
    admin, svc, anon, authed, client, dbName,
    async close() {
      await Promise.all([svc.end(), anon.end(), authed.end()]);
      await admin.end();
      const r = postgres(base.toString(), { max: 1, onnotice: () => {} });
      await r.unsafe(`drop database if exists ${dbName} with (force)`);
      await r.end();
    },
  };
}
