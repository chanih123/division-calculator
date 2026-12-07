import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { StatusPill } from "@/components/ui/status-pill";
import { BackLink } from "@/components/ui/page-header";
import { splitMethodLabels } from "@/lib/events/messages";
import { getEventDetails } from "@/lib/events/queries";
import { totalHeadcount } from "@/lib/events/units";
import { createClient } from "@/lib/supabase/server";
import { ShareMenu } from "./share-menu";
import { UnitsTab } from "./units-tab";

export const metadata: Metadata = { title: "אירוע | מחשבון חלוקה" };

const TABS = [
  { key: "expenses", label: "הוצאות" },
  { key: "balances", label: "יתרות" },
  { key: "units", label: "משתמשים" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EventPage({ params, searchParams }: PageProps<"/event/[id]">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <EventScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EventScreen({
  params,
  searchParams,
}: {
  params: PageProps<"/event/[id]">["params"];
  searchParams: PageProps<"/event/[id]">["searchParams"];
}) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const event = await getEventDetails(supabase, id, auth.user.id);
  if (!event) notFound();

  // Until the expenses stage, the working tab is the default.
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "units";
  const { data: token } = await supabase.rpc("get_invite_token", { p_event_id: id });
  const myUnit = event.units.find((u) => u.id === event.myUnitId);

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-6">
      <header className="flex flex-wrap items-center gap-3">
        <BackLink href="/" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold text-ink">{event.name}</h1>
          <p className="text-sm text-ink-soft">
            {event.units.length} משתמשים · {totalHeadcount(event.units)} נפשות · {splitMethodLabels[event.splitMethod]}
          </p>
        </div>
        {typeof token === "string" && (
          <ShareMenu eventId={event.id} eventName={event.name} token={token} canRotate={event.isOrganizer} />
        )}
      </header>

      <section className="flex items-center justify-between gap-3 rounded-[20px] bg-white p-5">
        <div className="min-w-0">
          <p className="text-sm text-ink-soft">{myUnit ? myUnit.name : event.isOrganizer ? "מארגנת" : ""}</p>
          {myUnit && <p className="text-lg font-bold text-ink">{myUnit.headcount} נפשות</p>}
        </div>
        <StatusPill status={event.status} />
      </section>

      <nav aria-label="לשוניות האירוע" className="grid grid-cols-3 gap-1 rounded-2xl bg-tint p-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/event/${event.id}?tab=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-medium ${
              t.key === tab ? "bg-white text-ink" : "text-ink-soft"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "units" && <UnitsTab event={event} />}
      {tab === "expenses" && <ComingSoon text="ההוצאות יופיעו כאן בקרוב. עוד קצת סבלנות." />}
      {tab === "balances" && <ComingSoon text="היתרות יופיעו כאן אחרי שיוזנו הוצאות. בקרוב." />}
    </main>
  );
}

function ComingSoon({ text }: { text: string }) {
  return <p className="rounded-[20px] bg-white p-5 text-center text-sm text-ink-soft">{text}</p>;
}
