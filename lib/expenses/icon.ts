// The icon of an expense, chosen from words in its description (there is no category field).

export type ExpenseIconKind = "home" | "food" | "drink" | "cart" | "car" | "ticket" | "receipt";

// Checked in this order; the first kind with a matching word wins.
const KEYWORDS: [ExpenseIconKind, string[]][] = [
  ["home", ["צימר", "מלון", "דירה", "לינה", "וילה", "בקתה", "אכסניה", "airbnb", "hotel"]],
  ["food", ["מסעדה", "אוכל", "ארוחה", "ארוחת", "פיצה", "המבורגר", "בשר", "מנגל", "על האש", "סושי", "פלאפל", "שווארמה", "גלידה", "עוגה", "restaurant", "pizza"]],
  ["drink", ["יין", "בירה", "שתייה", "שתיה", "משקאות", "קפה", "וודקה", "ויסקי", "אלכוהול", "wine", "beer", "coffee"]],
  ["cart", ["סופר", "קניות", "מכולת", "שוק", "שופרסל", "רמי לוי", "יוחננוף", "ויקטורי"]],
  ["car", ["דלק", "נסיעה", "מונית", "רכב", "חניה", "חנייה", "אוטובוס", "רכבת", "כביש 6", "taxi", "gas"]],
  ["ticket", ["כרטיס", "כניסה", "אטרקציה", "מוזיאון", "פארק", "סרט", "הופעה", "טיול", "סיור", "קייאקים", "ticket"]],
];

export function expenseIconKind(description: string | null | undefined): ExpenseIconKind {
  const text = (description ?? "").toLowerCase();
  if (!text.trim()) return "receipt";
  for (const [kind, words] of KEYWORDS) {
    if (words.some((w) => text.includes(w))) return kind;
  }
  return "receipt";
}
