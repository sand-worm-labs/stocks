import type { Metadata } from "next";

import { NotFoundScreen } from "@/components/ErrorScreen/NotFoundScreen";

export const metadata: Metadata = { title: "Page not found" };

// A strategy or a stock that isn't there, drawn inside the app's frame
export default function NotFound() {
  return <NotFoundScreen />;
}
