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
}
