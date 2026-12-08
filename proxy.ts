import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Everything except Next internals, static files, the home-screen manifest and icons
  // (the phone fetches them without a session), and the daily task (checks its own secret).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon/|apple-icon|api/cron/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
