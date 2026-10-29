#!/usr/bin/env python3
"""REVIEW-ONLY (Phase 1B). Pairs with migrations/003_admin_role_governance.sql.
Removes the client-side hard-coded admin phone allowlist (which also ships the
admin phone numbers in the public JavaScript bundle). Admin UI decisions then
come only from the database role (has_role), the same source RLS enforces.

Runs inside a COPY of the project (never the live tree). Every replacement
must match exactly once, otherwise the script aborts (source drifted).
Usage: apply_admin_ui_candidate.py <copy-root>"""
import pathlib, sys

root = pathlib.Path(sys.argv[1])
if root.resolve() == pathlib.Path("/dev-server").resolve():
    sys.exit("refusing to modify the live project tree")

def edit(rel, pairs):
    p = root / rel
    s = p.read_text()
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            sys.exit(f"{rel}: expected 1 match, found {n} for: {old[:70]!r}")
        s = s.replace(old, new)
    p.write_text(s)

# users domain: admin access = database role only; no client self-heal insert.
edit("src/domain/users/service.ts", [
    ('import { isAllowlistedAdmin } from "@/lib/admins";\n', ""),
    ("""  if (!user) return false;
  const isAdmin = await hasRole(user.id, "admin");
  if (isAdmin) return true;
  if (isAllowlistedAdmin(user)) {
    // Attempt the self-heal, then re-check the database. If RLS refuses the
    // insert (the normal case for a non-admin), access stays denied.
    await ensureRole(user.id, "admin");
    return hasRole(user.id, "admin");
  }
  return false;
};""", """  if (!user) return false;
  // Admin rows are granted only through the audited admin_grant_role RPC.
  return hasRole(user.id, "admin");
};"""),
    ("export { isAllowlistedAdmin };\n", ""),
])

# Floating role switcher: database role only.
edit("src/components/tekillah/RoleSwitcher.tsx", [
    ('import { isAllowlistedAdmin } from "@/lib/admins";\n', ""),
    ("""    if (isAllowlistedAdmin(user)) {
      setIsAdmin(true);
      return;
    }
""", ""),
])

# Navbar admin badge + welcome toast: database role only.
edit("src/components/tekillah/Navbar.tsx", [
    ('import { isAllowlistedAdmin } from "@/lib/admins";\n', 'import { usersService } from "@/domain";\n'),
    ("""  const isPrimaryAdmin = isAllowlistedAdmin(user);
""", """  const [isPrimaryAdmin, setIsPrimaryAdmin] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!user) { setIsPrimaryAdmin(false); return; }
    usersService.hasRole(user.id, "admin").then((v) => { if (alive) setIsPrimaryAdmin(v); });
    return () => { alive = false; };
  }, [user]);
"""),
])

# Auth redirect: no phone-based admin hint. Admins use admin.tklh.sa, whose
# shell already sends "/" to "/admin" (gated by RequireAdmin + RLS).
edit("src/pages/Auth.tsx", [
    ('import { isAllowlistedAdmin } from "@/lib/admins";\n', ""),
    ("""    // Navigation hint only — /admin itself is gated by RequireAdmin + RLS.
    const email = emailHint ?? user?.email;
    const phone = phoneHint ?? user?.phone;
    if (isAllowlistedAdmin({ email: email ?? undefined, phone: phone ?? undefined })) return "/admin";
    return isPendingPlanReady""", """    void emailHint; void phoneHint; // kept for call-site compatibility
    return isPendingPlanReady"""),
])

(root / "src/lib/admins.ts").unlink()
print("admin ui candidate applied to", root)
