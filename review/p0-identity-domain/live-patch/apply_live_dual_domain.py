#!/usr/bin/env python3
"""REVIEW-ONLY (P0). Minimal dual-domain patch for the CURRENT live code paths,
so the identity rename can run before Phase 1 (which still waits on SMS):

  * new identities are created ONLY on phone.tklh.sa;
  * lookups find an account on either domain (paginated — the live
    customer function read only the first 50 users), and stop on a conflict;
  * responses return the account's ACTUAL email so the browser signs in with it;
  * partner password sign-in tries the official identity, then the legacy one
    (window only; remove the fallback after the rename is verified).

It deliberately changes NOTHING else (the live code-echo behaviour remains a
separate P0 fixed only by Phase 1). Runs inside a COPY of the project, never
the live tree. Every replacement must match exactly once.
Usage: apply_live_dual_domain.py <copy-root>"""
import pathlib, shutil, sys

root = pathlib.Path(sys.argv[1])
if root.resolve() == pathlib.Path("/dev-server").resolve():
    sys.exit("refusing to modify the live project tree")
here = pathlib.Path(__file__).resolve().parent
core = here.parent / "functions/_shared/identity-domain.ts"

def edit(rel, pairs):
    p = root / rel
    s = p.read_text()
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            sys.exit(f"{rel}: expected 1 match, found {n} for: {old[:70]!r}")
        s = s.replace(old, new)
    p.write_text(s)

# Shared module, byte-identical in both runtimes.
shutil.copyfile(core, root / "supabase/functions/_shared/identity-domain.ts")
shutil.copyfile(core, root / "src/lib/identityDomain.ts")

# ------------------------------------------------------------- phone-otp ----
edit("supabase/functions/phone-otp/index.ts", [
    ('import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";',
     'import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";\n'
     'import { findPhoneIdentity } from "../_shared/identity-domain.ts";'),
    ('const EMAIL_DOMAIN = "@phone.tekillah.app";', 'const EMAIL_DOMAIN = "@phone.tklh.sa"; // new identities only; lookups use both domains'),
    ("""    const { data: usersData, error: listError } = await admin.auth.admin.listUsers();
    if (listError) throw listError;
    let user = usersData.users.find((entry) => entry.email?.toLowerCase() === email.toLowerCase()) ?? null;""",
     """    const found = await findPhoneIdentity(admin.auth.admin, phone);
    if (found.kind === "conflict") return json({ error: "Account needs review" }, 409);
    let user = null as Awaited<ReturnType<typeof admin.auth.admin.getUserById>>["data"]["user"];
    if (found.kind === "one") {
      const { data: got, error: getError } = await admin.auth.admin.getUserById(found.userId);
      if (getError) throw getError;
      user = got.user;
    }"""),
    ("return json({ ok: true, userId: user.id, email, password, needsProfile,",
     "return json({ ok: true, userId: user.id, email: user.email ?? email, password, needsProfile,"),
])

# ---------------------------------------------------------- partner-auth ----
edit("supabase/functions/partner-auth/index.ts", [
    ('const EMAIL_DOMAIN = "@phone.tekillah.app";', 'const EMAIL_DOMAIN = "@phone.tklh.sa"; // new identities only; lookups use both domains'),
    ("""    const findUser = async () => {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) throw error;
      return data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase()) ?? null;
    };""", """    const findUser = async () => {
      const found = await findPhoneIdentity(admin.auth.admin, phone);
      if (found.kind === "conflict") throw new Error("identity_conflict");
      if (found.kind === "none") return null;
      const { data, error } = await admin.auth.admin.getUserById(found.userId);
      if (error) throw error;
      return data.user;
    };"""),
    ("      return json({ ok: true, userId: newUser.id, email });", "      return json({ ok: true, userId: newUser.id, email: newUser.email ?? email });"),
    ("    return json({ ok: true, userId: user.id, email });", "    return json({ ok: true, userId: user.id, email: user.email ?? email });"),
])
p = root / "supabase/functions/partner-auth/index.ts"
s = p.read_text()
first_import = s.index("import ")
line_end = s.index("\n", first_import)
s = s[: line_end + 1] + 'import { findPhoneIdentity } from "../_shared/identity-domain.ts";\n' + s[line_end + 1 :]
p.write_text(s)

# -------------------------------------------------------------- frontend ----
edit("src/lib/phone.ts", [
    ("""const EMAIL_DOMAIN = "phone.tekillah.app";""",
     """// Official identity domain (phone.tklh.sa, null MX). Legacy lookups live in identityDomain.ts.
const EMAIL_DOMAIN = "phone.tklh.sa";"""),
])
edit("src/domain/partner/service.ts", [
    ('import { phoneToSyntheticEmail } from "@/lib/phone";',
     'import { signInPhonePasswordDual } from "@/lib/identityDomain";'),
    ("""  authService.signInWithPassword(phoneToSyntheticEmail(phoneE164), password);""",
     """  // Migration window: official identity first, legacy fallback. Set to false once
  // the rename is verified (zero legacy identities) — see P0 REPORT.md step 9.
  signInPhonePasswordDual(authService.signInWithPassword, phoneE164, password, { legacyFallback: true });"""),
])
edit("src/lib/admins.ts", [
    ("""export const PRIMARY_ADMIN_EMAILS = PRIMARY_ADMIN_PHONES.map(
  (p) => `${p.replace("+", "")}@phone.tekillah.app`,
);""", """// UI hint only (authority is the database role). Both identity domains during the window.
export const PRIMARY_ADMIN_EMAILS = PRIMARY_ADMIN_PHONES.flatMap((p) => [
  `${p.replace("+", "")}@phone.tklh.sa`,
  `${p.replace("+", "")}@phone.tekillah.app`,
]);"""),
])
print("live dual-domain candidate applied to", root)
