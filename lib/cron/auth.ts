import { timingSafeEqual } from "node:crypto";

/**
 * Is this request from Vercel Cron? Vercel sends "Authorization: Bearer <CRON_SECRET>".
 * Without a configured secret, nobody is allowed. Compared in constant time.
 */
export function isCronRequestAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authorization);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
