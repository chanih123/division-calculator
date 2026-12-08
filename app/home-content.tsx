import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { LogOutIcon, PlusIcon } from "@/components/ui/icons";
import { partitionEvents } from "@/lib/events/list";
import { describeBalance } from "@/lib/expenses/format";
import type { EventListItem } from "@/lib/events/types";
import { logOut } from "./(auth)/actions";
import { InviteLinkForm } from "./invite-link-form";

// Signed-in home screen: my events, open first, then previous ones.
export function HomeContent({
  name,
  events,
  isSiteAdmin = false,
}: {
  name: string;
  events: EventListItem[];
  isSiteAdmin?: boolean;
}) {
  const { open, previous } = partitionEvents(events);

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">שלום, {name}</h1>
        <form action={logOut}>
          <button
            type="submit"
            aria-label="יציאה"
            className="flex size-11 items-center justify-center rounded-2xl bg-white text-ink"
          >
            <LogOutIcon />
          </button>
        </form>
      </header>

      {events.length === 0 && (
        <p className="rounded-[20px] bg-white p-5 text-sm text-ink-soft">
          עוד אין אירועים. אפשר לפתוח אירוע חדש, או להצטרף דרך קישור הזמנה.
        </p>
      )}

      {open.length > 0 && (
        <section aria-labelledby="open-title" className="flex flex-col gap-2.5">
          <h2 id="open-title" className="text-sm font-medium text-ink-soft">
            אירועים פתוחים
          </h2>
          {open.map((e) => (
            <OpenEventCard key={e.id} event={e} />
          ))}
        </section>
      )}

      {previous.length > 0 && (
        <section aria-labelledby="previous-title" className="flex flex-col gap-2.5">
          <h2 id="previous-title" className="text-sm font-medium text-ink-soft">
            אירועים קודמים
          </h2>
          {previous.map((e) => (
            <PreviousEventCard key={e.id} event={e} />
          ))}
        </section>
      )}

      <div className="mt-auto flex flex-col gap-4">
        <InviteLinkForm />

        <Link
          href="/event/new"
          className="flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-primary text-base font-bold text-on-primary"
        >
          אירוע חדש
          <PlusIcon />
        </Link>

        <nav aria-label="החשבון שלי" className="flex justify-center gap-2">
          <Link
            href="/account/password"
            className="flex min-h-11 items-center rounded-2xl px-4 text-sm font-medium text-link"
          >
            שינוי סיסמה
          </Link>
          {isSiteAdmin && (
            <Link href="/admin" className="flex min-h-11 items-center rounded-2xl px-4 text-sm font-medium text-link">
              ניהול
            </Link>
          )}
        </nav>
      </div>
    </main>
  );
}

function subtitle(e: EventListItem) {
  const parts = [`${e.participantCount} משתמשים`, e.expenseCount === 1 ? "1 הוצאה" : `${e.expenseCount} הוצאות`];
  if (e.organizerNames.length > 0) parts.push(`מארגנת: ${e.organizerNames.join(", ")}`);
  return parts.join(" · ");
}

function OpenEventCard({ event }: { event: EventListItem }) {
  return (
    <Link href={`/event/${event.id}`} className="flex flex-col gap-3 rounded-[20px] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-bold text-ink">{event.name}</h3>
        <StatusPill status={event.status} />
      </div>
      <p className="text-sm text-ink-soft">{subtitle(event)}</p>
      {event.myUnitName && (
        <p className="flex items-center justify-between rounded-2xl bg-background px-4 py-3 text-sm">
          <span className="text-ink-soft">{event.myUnitName}</span>
          <MyBalance balance={event.myBalance} />
        </p>
      )}
    </Link>
  );
}

function MyBalance({ balance, className = "font-bold text-ink" }: { balance: number | null; className?: string }) {
  if (balance === null) return null;
  return <span className={className}>{describeBalance(balance).text}</span>;
}

function PreviousEventCard({ event }: { event: EventListItem }) {
  return (
    <Link
      href={`/event/${event.id}`}
      className="flex items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4"
    >
      <div className="min-w-0">
        <h3 className="truncate text-base font-medium text-ink">{event.name}</h3>
        <p className="text-sm text-ink-soft">{subtitle(event)}</p>
        {event.myUnitName && (
          <p className="text-sm text-ink-soft">
            {event.myUnitName}: <MyBalance balance={event.myBalance} className="font-medium text-ink" />
          </p>
        )}
      </div>
      <StatusPill status={event.status} />
    </Link>
  );
}
