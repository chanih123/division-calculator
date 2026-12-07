import type { Metadata } from "next";
import { BackLink } from "@/components/ui/page-header";
import { NewEventForm } from "./new-event-form";

export const metadata: Metadata = { title: "אירוע חדש | מחשבון חלוקה" };

export default function NewEventPage() {
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-8">
      <header className="flex items-center gap-3">
        <BackLink href="/" />
        <h1 className="text-2xl font-bold text-ink">אירוע חדש</h1>
      </header>
      <NewEventForm />
    </main>
  );
}
