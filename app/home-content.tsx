import { logOut } from "./(auth)/actions";

// Signed-in home screen. Events arrive in stage 5, so the list is empty for now.
export function HomeContent({ name }: { name: string }) {
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">שלום, {name}</h1>
        <form action={logOut}>
          <button
            type="submit"
            className="min-h-11 rounded-2xl bg-tint px-4 text-sm font-medium text-link"
          >
            יציאה
          </button>
        </form>
      </header>

      <section aria-labelledby="events-title" className="rounded-[20px] bg-white p-5">
        <h2 id="events-title" className="text-lg font-bold text-ink">
          האירועים שלי
        </h2>
        <p className="mt-2 text-sm text-ink-soft">עוד אין אירועים. כשיהיו, הם יופיעו כאן.</p>
      </section>
    </main>
  );
}
