import type { SplitMethod } from "@/lib/calc";

export type EventStatus = "open" | "closed" | "completed";
export type { SplitMethod };

export interface EventListItem {
  id: string;
  name: string;
  status: EventStatus;
  createdAt: string;
  myUnitName: string;
  myHeadcount: number;
  participantCount: number;
  organizerNames: string[];
  expenseCount: number;
  /** My unit's balance in agorot (positive: owed money). Null without a unit, or if it could not be calculated. */
  myBalance: number | null;
}
