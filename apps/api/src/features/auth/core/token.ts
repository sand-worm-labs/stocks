import { jwtVerify, SignJWT } from "jose";

import { settings } from "@/config/settings";

import { SESSION_TTL_SECONDS } from "./auth.constants";

const ISSUER = "sandworm-stocks";
const ALGORITHM = "HS256";

const CHAT_TICKET_SECONDS = 60;
const SHARE_LINK_SECONDS = 30 * 24 * 60 * 60;
const PREVIEW_SECONDS = 10 * 60;

// Read on use, so the app can start without it
function getSecret() {
  const value = settings().auth.secret;
  if (!value || value.length < 32) {
    throw new Error(
      "AUTH_SECRET must be set to a random string of 32 characters or more"
    );
  }
  return new TextEncoder().encode(value);
}

// A token reads only for the audience it was signed for: a share link is not a session
export const signFor = (
  audience: string,
  subject: string,
  seconds: number,
  claims: Record<string, unknown> = {}
) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(getSecret());

/** The token's claims, or nothing if it is missing, forged, expired or for another audience. */
export async function readFor(
  audience: string,
  token: string | null | undefined
) {
  if (!token) return undefined;
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience,
      algorithms: [ALGORITHM],
    });
    return payload;
  } catch {
    return undefined;
  }
}

async function readSubject(audience: string, token: string | null | undefined) {
  const payload = await readFor(audience, token);
  return payload?.sub;
}

export const signSession = (userId: string) =>
  signFor("session", userId, SESSION_TTL_SECONDS);

export const readSession = (token: string | undefined) =>
  readSubject("session", token);

export const signChatTicket = (userId: string) =>
  signFor("chat", userId, CHAT_TICKET_SECONDS);

export const readChatTicket = (ticket: string | null) =>
  readSubject("chat", ticket);

// A share link opens one strategy's report with no sign-in
export const signReportShare = (strategyId: string) =>
  signFor("report-share", strategyId, SHARE_LINK_SECONDS);

export const readReportShare = (token: string) =>
  readSubject("report-share", token);

// What was shown before money moved. Applying needs this token back, so what is done is what was shown.
export type PreviewClaims = {
  ownerId: string;
  strategyId: string;
  action: string;
  revision: number;
  digest: string;
};

export const signPreview = ({
  ownerId,
  strategyId,
  action,
  revision,
  digest,
}: PreviewClaims) =>
  signFor("preview", ownerId, PREVIEW_SECONDS, {
    sid: strategyId,
    act: action,
    rev: revision,
    dig: digest,
  });

export async function readPreview(
  token: string
): Promise<PreviewClaims | undefined> {
  const payload = await readFor("preview", token);
  if (!payload) return undefined;

  const { sub, sid, act, rev, dig } = payload;
  if (!sub || typeof sid !== "string" || typeof act !== "string") {
    return undefined;
  }
  if (typeof rev !== "number" || typeof dig !== "string") return undefined;

  return {
    ownerId: sub,
    strategyId: sid,
    action: act,
    revision: rev,
    digest: dig,
  };
}
