import { statusLabels } from "@/lib/events/messages";
import type { EventStatus } from "@/lib/events/types";
import { CheckIcon } from "./icons";

const styles: Record<EventStatus, string> = {
  open: "bg-primary text-on-primary",
  closed: "bg-closed-bg text-closed-text",
  completed: "bg-done-bg text-done-text",
};

export function StatusPill({ status }: { status: EventStatus }) {
  return (
    <span
      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3.5 text-sm font-medium ${styles[status]}`}
    >
      {statusLabels[status]}
      {status === "completed" && <CheckIcon width={16} height={16} />}
    </span>
  );
}
