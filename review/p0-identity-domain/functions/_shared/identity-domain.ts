// REVIEW-ONLY candidate (P0 identity-domain remediation).
// Targets (same file, copied verbatim):
//   supabase/functions/_shared/identity-domain.ts   (server functions; this file)
//   src/lib/identityDomain.ts                       (frontend)
//
// Phone accounts are email identities "<digits>@<domain>". The legacy domain
// is NOT controlled by the business; the official one is tklh.sa, and the
// identity subdomain phone.tklh.sa must publish a null MX so no auth email can
// ever be delivered for these identities.
//
// Runtime-neutral (no Deno / Node / browser globals beyond fetch types).

export const IDENTITY_DOMAIN = "phone.tklh.sa";
export const LEGACY_IDENTITY_DOMAIN = "phone.tekillah.app";

const PHONE_RE = /^\+9665\d{8}$/;
const SYNTHETIC_RE = /^(9665\d{8})@(phone\.tklh\.sa|phone\.tekillah\.app)$/;

export const isSaudiMobile = (phoneE164: string) => PHONE_RE.test(phoneE164);

/** Identity email on the official domain (the only domain new identities may use). */
export function identityEmail(phoneE164: string): string {
  if (!isSaudiMobile(phoneE164)) throw new Error("invalid_phone");
  return `${phoneE164.slice(1)}@${IDENTITY_DOMAIN}`;
}

/** Legacy identity email — lookup / migration only, never for creation. */
export function legacyIdentityEmail(phoneE164: string): string {
  if (!isSaudiMobile(phoneE164)) throw new Error("invalid_phone");
  return `${phoneE164.slice(1)}@${LEGACY_IDENTITY_DOMAIN}`;
}

/** Parses a synthetic identity email (either domain). Case-sensitive on purpose: identities are stored lowercase. */
export function parseIdentityEmail(email: string | null | undefined): { phone: string; legacy: boolean } | null {
  if (!email) return null;
  const m = SYNTHETIC_RE.exec(email);
  return m ? { phone: `+${m[1]}`, legacy: m[2] === LEGACY_IDENTITY_DOMAIN } : null;
}

// ---------------------------------------------------------------------------
// Paginated identity lookup over the auth admin API (both domains).
// ---------------------------------------------------------------------------

export interface AuthUserLite { id: string; email?: string | null; email_confirmed_at?: string | null }
export interface UserLister {
  listUsers(params: { page: number; perPage: number }): PromiseLike<{
    data: { users: AuthUserLite[] } | null;
    error: unknown;
  }>;
}

export type PhoneIdentity =
  | { kind: "none" }
  | { kind: "one"; userId: string; email: string; legacy: boolean }
  /** Both a legacy and an official identity exist for one phone: never pick one silently. */
  | { kind: "conflict"; userIds: string[] };

const MAX_PAGES = 1000; // 1,000,000 users at perPage=1000 — hard stop against runaway loops

/** Reads every page (the live functions previously read only the first page). */
export async function listAllUsers(admin: UserLister, perPage = 1000): Promise<AuthUserLite[]> {
  const all: AuthUserLite[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error } = await admin.listUsers({ page, perPage });
    if (error || !data) throw new Error("list_users_failed");
    all.push(...data.users);
    if (data.users.length < perPage) return all;
  }
  throw new Error("list_users_unbounded");
}

export async function findPhoneIdentity(admin: UserLister, phoneE164: string, perPage = 1000): Promise<PhoneIdentity> {
  const official = identityEmail(phoneE164);
  const legacy = legacyIdentityEmail(phoneE164);
  const hits = (await listAllUsers(admin, perPage)).filter((u) => u.email === official || u.email === legacy);
  if (hits.length === 0) return { kind: "none" };
  if (hits.length > 1) return { kind: "conflict", userIds: hits.map((h) => h.id) };
  return { kind: "one", userId: hits[0].id, email: hits[0].email as string, legacy: hits[0].email === legacy };
}

// ---------------------------------------------------------------------------
// Partner phone+password sign-in during the migration window.
// Official identity first; legacy only if the official one is rejected.
// The caller always gets ONE generic outcome, whichever attempt failed.
// ---------------------------------------------------------------------------

type SignInResult = { error: { status?: number; code?: string } | null };

/**
 * Generic over the sign-in result so the frontend keeps the auth client's
 * own return type. Returns the successful result, else the FIRST failure
 * (never reveals which domain an account is on).
 */
export async function signInPhonePasswordDual<R extends SignInResult>(
  signIn: (email: string, password: string) => PromiseLike<R>,
  phoneE164: string, password: string, opts: { legacyFallback: boolean },
): Promise<R> {
  const first = await signIn(identityEmail(phoneE164), password);
  if (!first.error || !opts.legacyFallback) return first;
  // Only an "invalid credentials" rejection may fall back; rate limits / outages must not.
  const invalid = first.error.status === 400 || first.error.code === "invalid_credentials";
  if (!invalid) return first;
  const second = await signIn(legacyIdentityEmail(phoneE164), password);
  return second.error ? first : second;
}
