// ISOLATED test gateway: stands in for the hosted backend URL in a COPY of the app.
// Listens on 127.0.0.1 only. Forwards /rest/v1 to a local PostgREST that talks ONLY to the
// disposable PostgreSQL at 127.0.0.1:54331 (database "browser", synthetic rows).
// Auth is a stub for FAKE users only: no OTP, no SMS, no hosted auth. Edge functions and storage are refused.
import { createHmac } from "node:crypto";

const SECRET = process.env.ISO_JWT_SECRET!;
const REST = "http://127.0.0.1:54410";
const PORT = 54400;
if (!SECRET || SECRET.length < 32) throw new Error("ISO_JWT_SECRET missing");

const b64 = (o: unknown) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
export function sign(payload: Record<string, unknown>) {
  const h = b64({ alg: "HS256", typ: "JWT" }), p = b64(payload);
  return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
}
function verify(token: string): Record<string, any> | null {
  const [h, p, s] = token.split(".");
  if (!s || createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") !== s) return null;
  const body = JSON.parse(Buffer.from(p, "base64url").toString());
  return body.exp && body.exp * 1000 < Date.now() ? null : body;
}

export const USERS: Record<string, { id: string; email: string; phone: string; name: string }> = {
  customer: { id: "00000000-0000-0000-0000-0000000000c1", email: "c1@test.invalid", phone: "+966500000101", name: "عميل تجريبي" },
  customer2: { id: "00000000-0000-0000-0000-0000000000c2", email: "c2@test.invalid", phone: "+966500000102", name: "عميل تجريبي ٢" },
  partner: { id: "00000000-0000-0000-0000-0000000000b1", email: "v1@test.invalid", phone: "+966500000201", name: "شريك تجريبي" },
  partner2: { id: "00000000-0000-0000-0000-0000000000b2", email: "v2@test.invalid", phone: "+966500000202", name: "شريك تجريبي ٢" },
  partner_hourly: { id: "00000000-0000-0000-0000-0000000000b3", email: "v3@test.invalid", phone: "+966500000203", name: "شريك تصوير تجريبي" },
  admin: { id: "00000000-0000-0000-0000-0000000000ad", email: "admin@test.invalid", phone: "+966500000301", name: "مسؤول تجريبي" },
};
const userObj = (u: (typeof USERS)[string]) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email, phone: u.phone.replace("+", ""),
  app_metadata: { provider: "email" }, user_metadata: { full_name: u.name }, created_at: "2026-01-01T00:00:00Z",
});
function session(who: string) {
  const u = USERS[who]; const exp = Math.floor(Date.now() / 1000) + 6 * 3600;
  return {
    access_token: sign({ sub: u.id, role: "authenticated", aud: "authenticated", email: u.email, exp }),
    refresh_token: `iso-refresh-${who}`, token_type: "bearer", expires_in: 6 * 3600, expires_at: exp, user: userObj(u),
  };
}
const CORS = {
  "access-control-allow-origin": "*", "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS", "access-control-expose-headers": "content-range,content-profile",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

Bun.serve({
  hostname: "127.0.0.1", port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === "/__iso/health") return json({ isolated: true, rest: REST, db: "127.0.0.1:54331/browser" });
    if (url.pathname.startsWith("/__iso/session/")) {
      const who = url.pathname.split("/").pop()!; return USERS[who] ? json(session(who)) : json({ error: "unknown" }, 404);
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const headers = new Headers();
      for (const k of ["authorization", "prefer", "accept", "content-type", "content-profile", "accept-profile", "range", "range-unit"]) {
        const v = req.headers.get(k); if (v) headers.set(k, v);
      }
      const bearer = headers.get("authorization")?.replace(/^Bearer /i, "");
      if (bearer && !verify(bearer)) return json({ message: "JWT invalid" }, 401);
      const r = await fetch(REST + url.pathname.slice(8) + url.search, {
        method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer(),
      });
      const out = new Headers(CORS); r.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) out.set(k, v); });
      return new Response(await r.arrayBuffer(), { status: r.status, headers: out });
    }
    if (url.pathname === "/auth/v1/user") {
      const t = verify(req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "");
      const u = t && Object.values(USERS).find((x) => x.id === t.sub);
      return u ? json(userObj(u)) : json({ msg: "invalid" }, 401);
    }
    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
      const body = await req.json().catch(() => ({}));
      const who = String(body.refresh_token ?? "").replace("iso-refresh-", "");
      return USERS[who] ? json(session(who)) : json({ error: "invalid_grant" }, 400);
    }
    if (url.pathname === "/auth/v1/logout") return new Response(null, { status: 204, headers: CORS });
    if (url.pathname.startsWith("/functions/v1/")) return json({ error: "edge functions are not available in the isolated environment" }, 503);
    return json({ error: "not available in the isolated environment" }, 404);
  },
});
console.log(`isolated gateway on http://127.0.0.1:${PORT}`);
