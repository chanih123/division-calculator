import type { SupabaseClient } from "@supabase/supabase-js";
import type { UnitBalance } from "@/lib/calc";
import { getEventDetails, type EventDetails } from "@/lib/events/queries";
import { getEventExpenses, type EventExpenses } from "@/lib/expenses/queries";
import { eventBalances } from "@/lib/expenses/to-calc";
import { buildReport, type SettlementReport } from "./report";

export interface SettlementState {
  event: EventDetails;
  data: EventExpenses;
  balances: UnitBalance[] | null;
  /** Null when the balances could not be calculated. */
  report: SettlementReport | null;
}

/** The event, its data and the settlement report, read as the user (through RLS). */
export async function getSettlementState(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
): Promise<SettlementState | null> {
  const [event, data] = await Promise.all([
    getEventDetails(supabase, eventId, userId),
    getEventExpenses(supabase, eventId),
  ]);
  if (!event) return null;
  const balances = eventBalances({
    units: event.units,
    expenses: data.expenses,
    participants: data.participants,
    transfers: data.transfers,
    splitMethod: event.splitMethod,
  });
  const report = balances ? buildReport({ balances, transfers: data.transfers, closedAt: event.closedAt }) : null;
  return { event, data, balances, report };
}
