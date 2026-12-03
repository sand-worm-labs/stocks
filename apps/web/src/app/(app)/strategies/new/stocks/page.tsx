import type { Metadata } from "next";

import { StartPage } from "@/components/Brief/StartPage";

export const metadata: Metadata = { title: "Stocks or a category" };

// The same page as the idea, opened on the other tab
export default function StockPickerPage() {
  return <StartPage />;
}
