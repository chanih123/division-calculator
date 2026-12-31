import { isCronRequestAuthorized } from "@/lib/cron/auth";
import { createSecretClient } from "@/lib/supabase/admin";

/**
 * Keep-alive: one small query, so the free Supabase project is not paused after a week
 * without activity. Called daily by Vercel Schedules (vercel.json -> schedules) and every
 * two days by GitHub Actions (.github/workflows/keep-alive.yml), both with CRON_SECRET.
 *
 * After the secret check, a failure says which kind it is ("reason"), so a manual check
 * shows the cause without opening the logs. No details beyond that.
 */
export async function GET(request: Request) {
  if (!isCronRequestAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const supabase = createSecretClient();
  if (!supabase) {
    console.error("keep-alive: SUPABASE_SECRET_KEY is not configured");
    return Response.json({ ok: false, reason: "missing_secret_key" }, { status: 500 });
  }

  // Counts rows without reading any of them.
  const { error } = await supabase.from("events").select("id", { count: "exact", head: true });
  if (error) {
    console.error("keep-alive failed: " + JSON.stringify({ code: error.code, message: error.message }));
    return Response.json({ ok: false, reason: "database_error" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
