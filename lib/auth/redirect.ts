/**
 * Returns `next` only if it is a safe internal path ("/event/abc?x=1"); otherwise "/".
 * Blocks open redirects such as "//evil.com", "/\evil.com" and "https://evil.com".
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  if (next.startsWith("//") || next.startsWith("/\\")) return "/";
  // Control characters (tabs/newlines are stripped by browsers and can hide a "//").
  if (/[\u0000-\u001F\u007F]/.test(next)) return "/";
  return next;
}

/** Builds "/login?next=..." for a protected path. */
export function loginUrlFor(pathWithQuery: string): string {
  const next = safeNextPath(pathWithQuery);
  return next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
}
