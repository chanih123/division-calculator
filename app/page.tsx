import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isSiteAdmin } from "@/lib/auth/account";
import { createClient } from "@/lib/supabase/server";
import { listMyEvents } from "@/lib/events/queries";
import { HomeContent } from "./home-content";

// Cache Components: reading the session cookie is request-time data, so it lives inside <Suspense>.
export default function Home() {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <SignedInHome />
    </Suspense>
  );
}

async function SignedInHome() {
  const supabase = await createClient();
  // getUser() verifies the session with Supabase; proxy.ts only does an optimistic check.
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", data.user.id)
    .maybeSingle();

  const name = profile?.display_name ?? (data.user.user_metadata?.display_name as string | undefined) ?? "";
  const events = await listMyEvents(supabase, data.user.id);
  return <HomeContent name={name} events={events} isSiteAdmin={isSiteAdmin(data.user.app_metadata)} />;
}
