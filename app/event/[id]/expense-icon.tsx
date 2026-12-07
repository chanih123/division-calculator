import { CarIcon, CartIcon, ForkKnifeIcon, GlassIcon, HomeIcon, ReceiptIcon, TicketIcon } from "@/components/ui/icons";
import { expenseIconKind, type ExpenseIconKind } from "@/lib/expenses/icon";

const ICONS: Record<ExpenseIconKind, typeof HomeIcon> = {
  home: HomeIcon,
  food: ForkKnifeIcon,
  drink: GlassIcon,
  cart: CartIcon,
  car: CarIcon,
  ticket: TicketIcon,
  receipt: ReceiptIcon,
};

/** The square icon of an expense, chosen from its description. */
export function ExpenseIcon({ description }: { description: string | null }) {
  const Icon = ICONS[expenseIconKind(description)];
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-tint text-link">
      <Icon width={22} height={22} />
    </span>
  );
}
