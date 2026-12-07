import type { EventListItem } from "./types";

/** Home screen: open events first section, closed and completed in the second. Newest first. */
export function partitionEvents(events: EventListItem[]): { open: EventListItem[]; previous: EventListItem[] } {
  const newestFirst = [...events].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    open: newestFirst.filter((e) => e.status === "open"),
    previous: newestFirst.filter((e) => e.status !== "open"),
  };
}
