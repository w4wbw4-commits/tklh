// REVIEW-ONLY candidate (P0). Target: supabase/functions/_shared/identity-domain-migrate.ts
// Renames legacy phone identities "<digits>@phone.tekillah.app" -> "<digits>@phone.tklh.sa" through the auth
// admin API. User IDs never change, so every foreign key (bookings, payments,
// invoices, roles, profiles, vendors…) is preserved by construction.
//
// Safety properties:
//   * dry-run by default; execute needs an explicit flag;
//   * idempotent: already-migrated identities are skipped;
//   * conflict-safe: if the official identity already exists for the same
//     phone, NEITHER account is touched and the pair is reported;
//   * verifies every rename by reading the user back;
//   * never sends email (admin update with email_confirm=true);
//   * never CONFIRMS anything: unconfirmed identities are reported, not renamed
//     (renaming with email_confirm=true would silently confirm them, and a
//     confirmed identity is trusted by the OTP flows);
//   * reports counts and user IDs only — no emails, no phone numbers.
//
// Rollback (official -> legacy) is refused unless the caller asserts the
// legacy domain is controlled by the business with a null MX, so a rollback
// can never reopen the original vulnerability.

import {
  IDENTITY_DOMAIN, LEGACY_IDENTITY_DOMAIN, listAllUsers, parseIdentityEmail,
  type AuthUserLite, type UserLister,
} from "./identity-domain.ts";

export interface AdminApi extends UserLister {
  updateUserById(id: string, attrs: { email: string; email_confirm: boolean }): PromiseLike<{
    data: { user: AuthUserLite | null } | null;
    error: { code?: string; status?: number } | null;
  }>;
  getUserById(id: string): PromiseLike<{ data: { user: AuthUserLite | null } | null; error: unknown }>;
}

export interface Plan {
  direction: "forward" | "rollback";
  toMigrate: { userId: string; target: string }[];
  alreadyDone: number;
  conflicts: { phoneUserIds: string[] }[];
  unconfirmed: string[];
  nonSynthetic: number;
  malformedSynthetic: number;
}

const LEGACY_SUFFIX = `@${LEGACY_IDENTITY_DOMAIN}`;
const OFFICIAL_SUFFIX = `@${IDENTITY_DOMAIN}`;

export function planMigration(users: AuthUserLite[], direction: "forward" | "rollback" = "forward"): Plan {
  const from = direction === "forward" ? LEGACY_SUFFIX : OFFICIAL_SUFFIX;
  const to = direction === "forward" ? OFFICIAL_SUFFIX : LEGACY_SUFFIX;
  const byEmail = new Map(users.filter((u) => u.email).map((u) => [u.email as string, u]));
  const plan: Plan = { direction, toMigrate: [], alreadyDone: 0, conflicts: [], unconfirmed: [], nonSynthetic: 0, malformedSynthetic: 0 };
  for (const u of users) {
    const email = u.email ?? "";
    const parsed = parseIdentityEmail(email);
    if (!parsed) {
      if (email.toLowerCase().endsWith(LEGACY_SUFFIX) || email.toLowerCase().endsWith(OFFICIAL_SUFFIX)) plan.malformedSynthetic++;
      else plan.nonSynthetic++;
      continue;
    }
    if (!email.endsWith(from)) { plan.alreadyDone++; continue; }
    if (!u.email_confirmed_at) { plan.unconfirmed.push(u.id); continue; }
    const target = email.slice(0, -from.length) + to;
    const clash = byEmail.get(target);
    if (clash) { plan.conflicts.push({ phoneUserIds: [u.id, clash.id] }); continue; }
    plan.toMigrate.push({ userId: u.id, target });
  }
  return plan;
}

export interface RunResult {
  mode: "dry-run" | "execute";
  direction: "forward" | "rollback";
  planned: number;
  migrated: number;
  alreadyDone: number;
  conflicts: { phoneUserIds: string[] }[];
  unconfirmed: string[];
  failed: { userId: string; reason: string }[];
  nonSynthetic: number;
  malformedSynthetic: number;
}

export async function runMigration(
  admin: AdminApi,
  opts: { execute: boolean; direction?: "forward" | "rollback"; legacyDomainControlledWithNullMx?: boolean; perPage?: number },
): Promise<RunResult> {
  const direction = opts.direction ?? "forward";
  if (direction === "rollback" && opts.legacyDomainControlledWithNullMx !== true) {
    throw new Error("rollback_refused_legacy_domain_not_asserted_safe");
  }
  const plan = planMigration(await listAllUsers(admin, opts.perPage ?? 1000), direction);
  const result: RunResult = {
    mode: opts.execute ? "execute" : "dry-run", direction, planned: plan.toMigrate.length, migrated: 0,
    alreadyDone: plan.alreadyDone, conflicts: plan.conflicts, unconfirmed: plan.unconfirmed, failed: [],
    nonSynthetic: plan.nonSynthetic, malformedSynthetic: plan.malformedSynthetic,
  };
  if (!opts.execute) return result;

  // Sequential on purpose: tiny population (31), clear per-user outcome, and
  // the auth server's email uniqueness turns any concurrent claim of the
  // target into a per-user failure instead of a duplicate.
  for (const { userId, target } of plan.toMigrate) {
    const upd = await admin.updateUserById(userId, { email: target, email_confirm: true });
    if (upd.error) { result.failed.push({ userId, reason: upd.error.code ?? `status_${upd.error.status ?? "unknown"}` }); continue; }
    const check = await admin.getUserById(userId);
    if (check.error || check.data?.user?.email !== target) { result.failed.push({ userId, reason: "verify_mismatch" }); continue; }
    result.migrated++;
  }
  return result;
}
