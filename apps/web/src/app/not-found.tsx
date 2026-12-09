import type { Metadata } from "next";

import { NotFoundScreen } from "@/components/ErrorScreen/NotFoundScreen";

export const metadata: Metadata = { title: "Page not found" };

// An address the app doesn't have at all, which is drawn without the app's frame
export default function NotFound() {
  return <NotFoundScreen isFullPage />;
}
