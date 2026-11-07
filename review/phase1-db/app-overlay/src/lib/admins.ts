// ---------------------------------------------------------------------------
// Phase 3 (isolated): no admin identities ship in the browser bundle any more.
// Admin access was already decided by the database role (`user_roles` via
// has_role + RLS); the old phone/email allowlist only drove navigation hints,
// a welcome toast and a self-heal attempt that RLS refuses anyway.
// Keeping the same exports lets every call site compile unchanged.
// ---------------------------------------------------------------------------
export const PRIMARY_ADMIN_PHONES: readonly string[] = [];
export const PRIMARY_ADMIN_EMAILS: readonly string[] = [];

/** Always false: admin status comes only from the server-side role. */
export const isAllowlistedAdmin = (_user?: { email?: string | null; phone?: string | null } | null) => false;
