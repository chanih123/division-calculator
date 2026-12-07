import { createBrowserClient } from "@supabase/ssr";

// Supabase client for the browser (Client Components), signed in through the same session
// cookies as the server. Used only to upload receipt photos straight to Storage, so the photo
// does not pass through a Server Action. Row Level Security applies as the user.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
