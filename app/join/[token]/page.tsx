import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { StatusPill } from "@/components/ui/status-pill";
import { unitHasRoom } from "@/lib/events/invite";
import { eventMessages } from "@/lib/events/messages";
import type { EventStatus } from "@/lib/events/types";
import { createClient } from "@/lib/supabase/server";
import { AddUnitForm, ThisIsMeButton } from "./join-forms";

export const metadata: Metadata = { title: "הצטרפות לאירוע | מחשבון חלוקה" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Invite {
  event_id: string;
  name: string;
  status: EventStatus;
  my_unit_id: string | null;
  units: { id: string; name: string; headcount: number; has_members: boolean; member_count: number }[];
}

export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <Join params={params} />
    </Suspense>
  );
}

async function Join({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createClient();
  // Not signed in: proxy.ts already sent the visitor to /login?next=/join/<token>.
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(`/join/${token}`)}`);

  const invite = UUID.test(token)
    ? ((await supabase.rpc("get_invite", { p_token: token })).data as Invite | null)
    : null;
  if (!invite) return <InvalidInvite />;

  // Already part of the event: straight to the event screen.
  if (invite.my_unit_id) redirect(`/event/${invite.event_id}`);

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-8">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-ink-soft">הוזמנת להצטרף לאירוע</p>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-ink">{invite.name}</h1>
          <StatusPill status={invite.status} />
        </div>
      </header>

      {invite.units.length > 0 && (
        <section aria-labelledby="who-title" className="flex flex-col gap-2.5">
          <h2 id="who-title" className="text-sm font-medium text-ink-soft">
            מי אתם ברשימה? נא לבחור &quot;זה אני&quot;
          </h2>
          {invite.units.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4">
              <div className="min-w-0">
                <p className="truncate text-base font-medium text-ink">{u.name}</p>
                <p className="text-sm text-ink-soft">
                  {u.headcount} נפשות · {u.member_count} מחוברים
                </p>
              </div>
              {unitHasRoom({ headcount: u.headcount, memberCount: u.member_count }) ? (
                <ThisIsMeButton token={token} unitId={u.id} />
              ) : (
                <span className="shrink-0 rounded-full bg-closed-bg px-3.5 py-1 text-sm font-medium text-closed-text">
                  מלא
                </span>
              )}
            </div>
          ))}
        </section>
      )}

      {invite.status === "open" ? (
        <AddUnitForm token={token} />
      ) : (
        <p className="rounded-2xl bg-white px-5 py-4 text-sm text-ink-soft">{eventMessages.inviteClosed}</p>
      )}
    </main>
  );
}

function InvalidInvite() {
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-5 py-8 text-center">
      <h1 className="text-2xl font-bold text-ink">הקישור לא תקין</h1>
      <p className="text-ink-soft">{eventMessages.invalidInvite}</p>
      <Link href="/" className="flex h-[54px] items-center rounded-2xl bg-primary px-8 text-base font-bold text-on-primary">
        לדף הבית
      </Link>
    </main>
  );
}
