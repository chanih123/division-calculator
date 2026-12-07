// Uses the secret key: must never reach the browser. Importing this file from a Client
// Component fails the build.
import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isInEventFolder } from "@/lib/expenses/validation";

/**
 * Removes receipt photos that no expense points to any more, so they do not pile up in
 * Storage (1GB on the free plan).
 *
 * Server only (Server Actions): uses the secret key, which bypasses every permission.
 * Callers pass only paths they read, as the signed-in user, from an expense row that the
 * same user has just been allowed (by Row Level Security) to edit or delete, together with
 * that expense's event id. Only paths directly inside that event's folder are deleted;
 * anything else is skipped and logged. The Storage delete policy alone ("uploader or
 * organizer") would leave a photo behind when, for example, the author replaces a photo
 * that an organizer had added.
 *
 * Falls back to the user's own client when the secret key is not configured.
 */
export async function removeReceipts(eventId: string, paths: string[], userClient: SupabaseClient): Promise<void> {
  const unique = [...new Set(paths.filter(Boolean))];
  const allowed = unique.filter((p) => isInEventFolder(eventId, p));
  if (allowed.length < unique.length) {
    console.error("receipt cleanup skipped paths outside the event folder: " + (unique.length - allowed.length));
  }
  if (allowed.length === 0) return;

  const secret = process.env.SUPABASE_SECRET_KEY;
  const client = secret
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, secret, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : userClient;

  const { error } = await client.storage.from("receipts").remove(allowed);
  // Not fatal for the user: the expense itself was saved. Logged for the developer.
  if (error) console.error("receipt cleanup failed: " + JSON.stringify({ message: error.message }));
}
