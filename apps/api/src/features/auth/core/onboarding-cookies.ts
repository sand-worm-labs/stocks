import type { FastifyReply } from "fastify";

import { getOnboardedMarker } from "./onboarding-marker";

// The cookies the first run leaves in the browser. The web app writes them, and sign-in writes `done` for an account it already knows.
export const ONBOARDING_COOKIES = {
  done: "sw_onboarded",
  welcome: "sw_welcome",
  name: "sw_name",
  interests: "sw_interests",
} as const;

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

// Tells the web app this person is past onboarding, so it isn't shown to them on a browser that has never seen it
export function markOnboarded(
  reply: FastifyReply,
  userId: string,
  secure: boolean
) {
  void reply.setCookie(ONBOARDING_COOKIES.done, getOnboardedMarker(userId), {
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: A_YEAR_IN_SECONDS,
  });
}
