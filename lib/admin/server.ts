import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isSiteAdmin } from "@/lib/auth/account";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user, only if they are the site admin; otherwise null.
 * getUser() asks Supabase (it does not trust the cookie alone), and app_metadata
 * cannot be changed by the user. Call this at the start of every admin page and action,
 * before anything that uses the secret key.
 */
export async function getSiteAdmin(): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !isSiteAdmin(data.user.app_metadata)) return null;
  return { supabase, user: data.user };
}
