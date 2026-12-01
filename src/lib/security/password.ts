// ---------------------------------------------------------------------------
// Password rule for accounts that choose their own password. The same rule is
// enforced on the server in supabase/functions/partner-auth.
// ---------------------------------------------------------------------------
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 72;

/** 10–72 characters with a lowercase letter, an uppercase letter and a digit. */
export const isStrongPassword = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length >= PASSWORD_MIN_LENGTH &&
  value.length <= PASSWORD_MAX_LENGTH &&
  /[a-z]/.test(value) &&
  /[A-Z]/.test(value) &&
  /\d/.test(value);
