import Link from "next/link";

import { buttonVariants } from "@/components/Button/Button";
import { routeHref } from "@/config/routes";

import { ErrorScreen } from "./ErrorScreen";

const LINKS = [
  { label: "Strategies", href: routeHref("portfolios") },
  { label: "Markets", href: routeHref("markets") },
];

export function NotFoundScreen({ isFullPage }: { isFullPage?: boolean }) {
  return (
    <ErrorScreen
      code="404"
      title="Page not found"
      text="The page you're looking for isn't here. It may have been moved, or deleted."
      image="not-found"
      isFullPage={isFullPage}
    >
      <Link
        href="/"
        className={buttonVariants({ intent: "dark", size: "compact" })}
      >
        Go home
      </Link>
      {LINKS.map(({ label, href }) => (
        <Link
          key={label}
          href={href ?? "/"}
          className={buttonVariants({ intent: "outline", size: "compact" })}
        >
          {label}
        </Link>
      ))}
    </ErrorScreen>
  );
}
