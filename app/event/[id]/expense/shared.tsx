import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CloseIcon } from "@/components/ui/icons";
import { getEventDetails } from "@/lib/events/queries";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The signed-in user's view of the event, or a 404 when the id is wrong or the event is not visible. */
export async function loadEvent(eventId: string, ...otherIds: string[]) {
  if (![eventId, ...otherIds].every((id) => UUID.test(id))) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const event = await getEventDetails(supabase, eventId, auth.user.id);
  if (!event) notFound();
  return { supabase, event };
}

/** Full-screen expense page: a close button and a title, as in docs/design/add-expense.png. */
export function ExpenseScreen({
  title,
  closeHref,
  children,
}: {
  title: string;
  closeHref: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-6">
      <header className="flex items-center gap-3">
        <Link
          href={closeHref}
          aria-label="סגירה"
          className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-ink"
        >
          <CloseIcon />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold text-ink">{title}</h1>
      </header>
      {children}
    </main>
  );
}
