import type { SupabaseClient } from "@supabase/supabase-js";
import { eventBalances } from "@/lib/expenses/to-calc";
import type { EventListItem, EventStatus, SplitMethod } from "./types";

// Never "select *" on events: the invite_token column is not readable (see stage 5 migration).
const EVENT_COLUMNS = "id, name, split_method, status, created_at, closed_at, settlement_version";

export interface EventUnit {
  id: string;
  name: string;
  headcount: number;
  paymentPhone: string | null;
  /** Paid for or takes part in an expense: cannot be deleted. */
  hasExpenses: boolean;
  members: { userId: string; name: string; phone: string | null }[];
}

export interface EventDetails {
  id: string;
  name: string;
  status: EventStatus;
  splitMethod: SplitMethod;
  /** When the event was last closed (null if never). Marks since then are this round's "paid" list. */
  closedAt: string | null;
  /** Goes up on every mark, unmark and status change (see the stage 7 migration). */
  settlementVersion: number;
  units: EventUnit[];
  organizers: { userId: string; name: string }[];
  myUserId: string;
  isOrganizer: boolean;
  myUnitId: string | null;
}

type Client = SupabaseClient;

export async function listMyEvents(supabase: Client, userId: string): Promise<EventListItem[]> {
  const { data: events } = await supabase.from("events").select(EVENT_COLUMNS);
  if (!events?.length) return [];
  const ids = events.map((e) => e.id);

  const [
    { data: units },
    { data: members },
    { data: organizers },
    { data: expenses },
    { data: participants },
    { data: transfers },
  ] = await Promise.all([
    // Same order as the event screen: it decides who gets a leftover agora.
    supabase.from("units").select("id, event_id, name, headcount").in("event_id", ids).order("created_at").order("name"),
    supabase.from("unit_members").select("unit_id, event_id, user_id").in("event_id", ids),
    supabase.from("event_organizers").select("event_id, user_id").in("event_id", ids),
    supabase.from("expenses").select("id, event_id, amount, paid_by_unit_id").in("event_id", ids),
    supabase.from("expense_participants").select("expense_id, event_id, unit_id, headcount_override").in("event_id", ids),
    supabase.from("transfers").select("event_id, from_unit_id, to_unit_id, amount").in("event_id", ids),
  ]);
  const { data: myUnits } = await supabase
    .from("units")
    .select("id, event_id, name, headcount")
    .in("id", (members ?? []).filter((m) => m.user_id === userId).map((m) => m.unit_id));

  const organizerIds = [...new Set((organizers ?? []).map((o) => o.user_id))];
  const { data: profiles } = organizerIds.length
    ? await supabase.from("profiles").select("id, display_name").in("id", organizerIds)
    : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, p.display_name as string]));

  return events.map((e) => {
    const mine = (myUnits ?? []).find((u) => u.event_id === e.id);
    const eventExpenses = (expenses ?? []).filter((x) => x.event_id === e.id);
    let myBalance: number | null = null;
    if (mine) {
      const balances = eventBalances({
        units: (units ?? []).filter((u) => u.event_id === e.id),
        expenses: eventExpenses,
        participants: (participants ?? []).filter((p) => p.event_id === e.id),
        transfers: (transfers ?? []).filter((t) => t.event_id === e.id),
        splitMethod: e.split_method as SplitMethod,
      });
      myBalance = balances?.find((b) => b.unitId === mine.id)?.balance ?? null;
    }
    return {
      id: e.id,
      name: e.name,
      status: e.status as EventStatus,
      createdAt: e.created_at,
      myUnitName: mine?.name ?? "",
      myHeadcount: mine?.headcount ?? 0,
      participantCount: (units ?? []).filter((u) => u.event_id === e.id).length,
      organizerNames: (organizers ?? [])
        .filter((o) => o.event_id === e.id)
        .map((o) => nameOf.get(o.user_id) ?? "")
        .filter(Boolean),
      expenseCount: eventExpenses.length,
      myBalance,
    };
  });
}

/** Everything the event screen needs, or null if the user cannot see the event. */
export async function getEventDetails(
  supabase: Client,
  eventId: string,
  userId: string,
): Promise<EventDetails | null> {
  const { data: event } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", eventId).maybeSingle();
  if (!event) return null;

  const [{ data: units }, { data: members }, { data: organizers }, { data: paid }, { data: shared }] = await Promise.all([
    supabase
      .from("units")
      .select("id, name, headcount, payment_phone, created_at")
      .eq("event_id", eventId)
      .order("created_at")
      .order("name"),
    supabase.from("unit_members").select("unit_id, user_id, created_at").eq("event_id", eventId).order("created_at"),
    supabase.from("event_organizers").select("user_id").eq("event_id", eventId),
    supabase.from("expenses").select("paid_by_unit_id").eq("event_id", eventId),
    supabase.from("expense_participants").select("unit_id").eq("event_id", eventId),
  ]);
  const withExpenses = new Set([
    ...(paid ?? []).map((e) => e.paid_by_unit_id),
    ...(shared ?? []).map((e) => e.unit_id),
  ]);

  const userIds = [...new Set([...(members ?? []).map((m) => m.user_id), ...(organizers ?? []).map((o) => o.user_id)])];
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id, display_name, phone").in("id", userIds)
    : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, p.display_name as string]));
  const phoneOf = new Map((profiles ?? []).map((p) => [p.id, p.phone as string]));

  const myMembership = (members ?? []).find((m) => m.user_id === userId);
  return {
    id: event.id,
    name: event.name,
    status: event.status as EventStatus,
    splitMethod: event.split_method as SplitMethod,
    closedAt: (event.closed_at as string | null) ?? null,
    settlementVersion: (event.settlement_version as number) ?? 0,
    units: (units ?? []).map((u) => ({
      id: u.id,
      name: u.name,
      headcount: u.headcount,
      paymentPhone: u.payment_phone,
      hasExpenses: withExpenses.has(u.id),
      members: (members ?? [])
        .filter((m) => m.unit_id === u.id)
        .map((m) => ({ userId: m.user_id, name: nameOf.get(m.user_id) ?? "", phone: phoneOf.get(m.user_id) ?? null })),
    })),
    organizers: (organizers ?? []).map((o) => ({ userId: o.user_id, name: nameOf.get(o.user_id) ?? "" })),
    myUserId: userId,
    isOrganizer: (organizers ?? []).some((o) => o.user_id === userId),
    myUnitId: myMembership?.unit_id ?? null,
  };
}
