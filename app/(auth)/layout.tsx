// Shared frame for the login and signup screens: one column on the phone,
// a centered card (max 420px) on larger screens.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-8">
      <div className="flex w-full max-w-[420px] flex-col gap-4">
        <p className="text-center text-sm font-medium text-ink-soft">מחשבון חלוקה</p>
        <div className="rounded-[20px] bg-white p-5 sm:p-6">{children}</div>
      </div>
    </main>
  );
}
