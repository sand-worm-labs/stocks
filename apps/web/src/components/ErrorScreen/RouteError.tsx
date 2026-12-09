"use client";

import Link from "next/link";

import { buttonVariants } from "@/components/Button/Button";
import { ApiError } from "@/lib/strategies/client";

import { ErrorScreen } from "./ErrorScreen";

type RouteErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
  isFullPage?: boolean;
};

// What a page that broke while it was being drawn says. The error's own words are never shown: on the server they are hidden by Next, and
// in the browser they are for a developer. A person gets the reference, which finds it in the logs.
export function RouteError({ error, reset, isFullPage }: RouteErrorProps) {
  const isOffline = error instanceof ApiError && error.status === 0;

  return (
    <ErrorScreen
      code="!"
      title={isOffline ? "Can't reach the server" : "Something went wrong"}
      text={
        isOffline
          ? "Check your connection, then try again."
          : `This page broke while it was loading. Try again, and if it keeps happening, tell us.${error.digest ? ` Reference: ${error.digest}` : ""}`
      }
      image="error"
      isFullPage={isFullPage}
    >
      <button
        type="button"
        onClick={reset}
        className={buttonVariants({ intent: "dark", size: "compact" })}
      >
        Try again
      </button>
      <Link
        href="/"
        className={buttonVariants({ intent: "outline", size: "compact" })}
      >
        Go home
      </Link>
    </ErrorScreen>
  );
}
