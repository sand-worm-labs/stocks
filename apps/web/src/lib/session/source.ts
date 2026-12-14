import { cookies } from "next/headers";
import { cache } from "react";

import { sessionMockData } from "@/_mockdata/session";
import { TRADING_MODE_COOKIE, TRADING_MODE_LABEL } from "@/constants/portfolio";
import { REGION_COOKIE } from "@/constants/region";
import { getSignedInUserId } from "@/lib/auth/session";
import { readOnboarding } from "@/lib/onboarding/profile";
import { isCountryCode } from "@/lib/region/countries";

import type { Session } from "@/types/session";

async function readSavedRegion() {
  try {
    const value = (await cookies()).get(REGION_COOKIE)?.value;
    return isCountryCode(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

async function readSavedMode(): Promise<keyof typeof TRADING_MODE_LABEL> {
  try {
    return (await cookies()).get(TRADING_MODE_COOKIE)?.value === "live"
      ? "live"
      : "testnet";
  } catch {
    return "testnet";
  }
}

// Cached for the render, so the layout and the page share one read. Who is signed in and where they live come from cookies;
// the rest of the profile is still the mock until accounts and settings are stored.
export const getSession = cache(async (): Promise<Session> => {
  const { profile, done, welcomePending } = await readOnboarding();
  const userId = await getSignedInUserId();

  return {
    ...sessionMockData,
    // The name's cookie outlasts the sign-in, and must not greet whoever has the browser next
    user: { firstName: userId ? profile.name : undefined },
    userId,
    network: { ...sessionMockData.network, mode: await readSavedMode() },
    region: await readSavedRegion(),
    onboarded: done,
    welcomePending,
    interests: profile.interests,
  };
});
