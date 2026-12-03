import type { Metadata } from "next";

import { StartPage } from "@/components/Brief/StartPage";

export const metadata: Metadata = { title: "Home" };

// Home is the AI text box and nothing else. What a person has is on Portfolio.
export default function HomePage() {
  return <StartPage />;
}
