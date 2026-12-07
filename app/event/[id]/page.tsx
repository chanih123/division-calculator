import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmButton } from "@/components/ui/action-form";
import { BackLink } from "@/components/ui/page-header";
import { splitMethodLabels } from "@/lib/events/messages";
import { eventPermissions } from "@/lib/events/permissions";
import { getEventDetails } from "@/lib/events/queries";
import { getEventExpenses } from "@/lib/expenses/queries";
import { eventBalances } from "@/lib/expenses/to-calc";
import { totalHeadcount } from "@/lib/events/units";
import { settlementMessages } from "@/lib/settlement/messages";
import { createClient } from "@/lib/supabase/server";
import { closeEvent } from "../report-actions";
import { BalanceCard } from "./balance-card";
import { BalancesTab } from "./balances-tab";
import { ExpensesTab } from "./expenses-tab";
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

  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "expenses";
  const [{ data: token }, data] = await Promise.all([
    supabase.rpc("get_invite_token", { p_event_id: id }),
    getEventExpenses(supabase, id),
  ]);
  // Calculated on every visit with the current split method; nothing is stored.
  const balances = eventBalances({
    units: event.units,
    expenses: data.expenses,
    participants: data.participants,
    transfers: data.transfers,
    splitMethod: event.splitMethod,
  });
  const total = data.expenses.reduce((sum, e) => sum + e.amount, 0);
  const perms = eventPermissions({ isOrganizer: event.isOrganizer, status: event.status });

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

      <BalanceCard event={event} balances={balances} total={total} />

      {event.status !== "open" && (
        <Link
          href={`/event/${event.id}/report`}
          className="flex h-[54px] items-center justify-center rounded-2xl bg-primary text-base font-bold text-on-primary"
        >
          לדוח ההתחשבנות
        </Link>
      )}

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
      {tab === "expenses" && <ExpensesTab event={event} data={data} />}
      {tab === "balances" && <BalancesTab event={event} balances={balances} />}

      {perms.close && (
        <div className="mt-auto pt-4">
          <ConfirmButton
            action={closeEvent}
            hidden={{ eventId: event.id }}
            label="סגירת האירוע והפקת דוח"
            message={settlementMessages.closeConfirm}
            confirmText="סגירה"
          />
        </div>
      )}
    </main>
  );
}
