import type { MetadataRoute } from "next";

// "Add to Home Screen": opens like an app, without the browser's address bar.
// No offline mode.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "מחשבון חלוקה",
    short_name: "חלוקה",
    description: "חישוב מי חייב כמה למי אחרי יציאה, טיול או מסיבה משותפת",
    lang: "he",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F3F8FB",
    theme_color: "#F3F8FB",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
