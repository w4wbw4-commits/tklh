// ---------------------------------------------------------------------------
// Post-sign-in redirects come from the URL, so only same-site paths are
// followed: a single leading "/" and nothing that a browser could read as
// another host ("//host", "/\host") or as a scheme.
// ---------------------------------------------------------------------------
export const safeRedirectPath = (value: string | null | undefined, fallback: string): string => {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f]/.test(value) || value.includes("://")) return fallback;
  return value;
};
