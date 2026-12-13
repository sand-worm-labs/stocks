import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { routeHref } from "@/config/routes";
import { ONBOARDING_PATH } from "@/constants/onboarding";
import { getSession } from "@/lib/session/source";
import { getOwnerId } from "@/lib/strategies/source";

export const metadata: Metadata = { title: "New strategy" };

export default async function NewPortfolioPage() {
  const [ownerId, { onboarded }] = await Promise.all([
    getOwnerId(),
    getSession(),
  ]);
  // A visitor can look at the idea box; the first run is for someone with an account
  const needsFirstRun = Boolean(ownerId) && !onboarded;
  redirect(needsFirstRun ? ONBOARDING_PATH : (routeHref("brief") ?? "/"));
}
