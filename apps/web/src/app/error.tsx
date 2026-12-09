"use client";

import { RouteError } from "@/components/ErrorScreen/RouteError";

export default function Error(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError {...props} isFullPage />;
}
