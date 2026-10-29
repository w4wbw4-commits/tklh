// Integration harness: creates a throwaway database on an ISOLATED local PostgreSQL,
// applies bootstrap.sql + candidate 001, and exposes per-role connections.
// Refuses anything that is not loopback or looks like a hosted/real project database.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export function assertIsolated(url: string | undefined): URL {
  if (!url) throw new Error("REVIEW_DB_URL not set: integration tests are BLOCKED (no isolated database)");
  const u = new URL(url);
  if (!["127.0.0.1", "localhost", "[::1]", "::1"].includes(u.hostname)) throw new Error("REVIEW_DB_URL must be a loopback address");
  if (/supabase|pooler|lovable/i.test(url)) throw new Error("REVIEW_DB_URL looks like a hosted database");
  return u;
}

export interface Harness { admin: postgres.Sql; svc: postgres.Sql; anon: postgres.Sql; authed: postgres.Sql; dbName: string; close(): Promise<void> }

export async function createHarness(opts: { rollback?: boolean } = {}): Promise<Harness> {
  const base = assertIsolated(process.env.REVIEW_DB_URL);
  const root = postgres(base.toString(), { max: 1, onnotice: () => {} });
  const guard = await root`select to_regclass('supabase_migrations.schema_migrations') as m, to_regclass('drizzle.__drizzle_migrations') as d`;
  if (guard[0].m || guard[0].d) { await root.end(); throw new Error("Target server looks like a real project database — refusing"); }
  const dbName = `decor_review_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await root.unsafe(`create database ${dbName}`);
  await root.end();
  const at = (user?: string) => { const u = new URL(base.toString()); u.pathname = `/${dbName}`; if (user) { u.username = user; u.password = ""; } return u.toString(); };
  const admin = postgres(at(), { max: 2, onnotice: () => {} });
  await admin.unsafe(readFileSync(here("./bootstrap.sql"), "utf8"));
  await admin.unsafe(readFileSync(here("../migrations/001_decor_studio.sql"), "utf8"));
  if (opts.rollback) await admin.unsafe(readFileSync(here("../migrations/001_rollback.sql"), "utf8"));
  const svc = postgres(at("svc_login"), { max: 2, onnotice: () => {} });
  const anon = postgres(at("anon_login"), { max: 1, onnotice: () => {} });
  const authed = postgres(at("auth_login"), { max: 1, onnotice: () => {} });
  return {
    admin, svc, anon, authed, dbName,
    async close() {
      await Promise.all([svc.end(), anon.end(), authed.end()]);
      await admin.end();
      const r = postgres(base.toString(), { max: 1, onnotice: () => {} });
      await r.unsafe(`drop database if exists ${dbName} with (force)`);
      await r.end();
    },
  };
}

/** Run a query as a signed-in user (sets the JWT sub the way PostgREST does). */
export async function asUser<T>(sql: postgres.Sql, uid: string, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async tx => { await tx`select set_config('request.jwt.claim.sub', ${uid}, true)`; return fn(tx); }) as Promise<T>;
}
