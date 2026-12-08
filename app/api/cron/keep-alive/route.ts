import { isCronRequestAuthorized } from "@/lib/cron/auth";
import { createSecretClient } from "@/lib/supabase/admin";

/**
 * Daily task (vercel.json -> crons): one small query, so the free Supabase project
 * is not paused after a week without activity. Only Vercel Cron may call it.
 */
export async function GET(request: Request) {
  if (!isCronRequestAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const supabase = createSecretClient();
  if (!supabase) {
    console.error("keep-alive: SUPABASE_SECRET_KEY is not configured");
    return Response.json({ ok: false }, { status: 500 });
  }

  // Counts rows without reading any of them.
  const { error } = await supabase.from("events").select("id", { count: "exact", head: true });
  if (error) {
    console.error("keep-alive failed: " + JSON.stringify({ code: error.code, message: error.message }));
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true });
}
