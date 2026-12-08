import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import "./globals.css";

const heebo = Heebo({
  variable: "--font-heebo",
  subsets: ["hebrew", "latin"],
});

export const metadata: Metadata = {
  title: "מחשבון חלוקה",
  description: "חישוב מי חייב כמה למי אחרי יציאה, טיול או מסיבה משותפת",
  // Opened from the iPhone home screen: full screen, with this name under the icon.
  appleWebApp: { capable: true, title: "חלוקה", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#F3F8FB",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
