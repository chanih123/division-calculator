import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { CHANGE_PASSWORD_PATH, mustChangePassword } from "@/lib/auth/account";
import { loginUrlFor } from "@/lib/auth/redirect";

const PUBLIC_PATHS = ["/login", "/signup"];

// Refreshes the session cookie and redirects by login state.
// This is an optimistic check only; pages and actions verify the user again on the server.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const loggedIn = !!data?.claims;
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.includes(pathname);

  const redirectTo = (url: string) => {
    const redirect = NextResponse.redirect(new URL(url, request.url));
    // Keep any refreshed session cookies on the redirect.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!loggedIn && !isPublic) return redirectTo(loginUrlFor(pathname + search));
  if (loggedIn && isPublic) return redirectTo("/");
  // Signed in with a temporary password from the site admin: pick a new one first.
  if (loggedIn && mustChangePassword(data?.claims?.app_metadata) && pathname !== CHANGE_PASSWORD_PATH) {
    return redirectTo(CHANGE_PASSWORD_PATH);
  }
  return response;
}
