import Link from "next/link";
import { BackIcon } from "./icons";

export function BackLink({ href, label = "חזרה" }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-ink"
    >
      <BackIcon />
    </Link>
  );
}
