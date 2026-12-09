import { PiArrowLeft } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";
import { type RouteId, ROUTES } from "@/config/routes";

type BackLinkProps = {
  route: RouteId;
  // For a page of one thing, such as a strategy: which one, and its name in place of the route's
  slug?: string;
  label?: string;
};

export function BackLink({ route, slug, label }: BackLinkProps) {
  return (
    <AppLink
      route={route}
      slug={slug}
      className="text-ink-400 hover:text-ink-100 -my-3 inline-flex items-center gap-1.5 py-3 text-sm font-medium transition-colors"
    >
      <PiArrowLeft aria-hidden="true" />
      {label ?? ROUTES[route].label}
    </AppLink>
  );
}
