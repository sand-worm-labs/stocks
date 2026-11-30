import { jwtVerify, SignJWT } from "jose"

import { SESSION_TTL_SECONDS } from "./auth.constants"
import { settings } from "@/config/settings"

const ISSUER = "sandworm-stocks"
const AUDIENCE = "session"

// Read when it is needed, so the app starts without it and a missing one fails the sign-in with a clear reason
function secret() {
  const value = settings().auth.secret
  if (!value || value.length < 32)
    throw new Error("AUTH_SECRET must be set to a random string of 32 characters or more")
  return new TextEncoder().encode(value)
}

// Our own session for a person Dynamic has verified, kept in an httpOnly cookie. It holds only who they are.
export const signSession = (userId: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret())

export async function readSession(token: string | undefined) {
  if (!token) return undefined
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER, audience: AUDIENCE, algorithms: ["HS256"] })
    return payload.sub
  } catch {
    return undefined
  }
}

export const signChatTicket = (userId: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience("chat")
    .setIssuedAt()
    .setExpirationTime("60s")
    .sign(secret())

export async function readChatTicket(ticket: string | null) {
  if (!ticket) return undefined
  try {
    const { payload } = await jwtVerify(ticket, secret(), { issuer: ISSUER, audience: "chat", algorithms: ["HS256"] })
    return payload.sub
  } catch {
    return undefined
  }
}

// A link to one strategy's report that anyone holding it can open, with no sign-in. It names only the strategy and when it stops working,
// and is signed, so it can't be made for another strategy or kept alive past its end.
const SHARE_DAYS = 30

export const signReportShare = (strategyId: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(strategyId)
    .setIssuer(ISSUER)
    .setAudience("report-share")
    .setIssuedAt()
    .setExpirationTime(`${SHARE_DAYS}d`)
    .sign(secret())

export async function readReportShare(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER, audience: "report-share", algorithms: ["HS256"] })
    return payload.sub
  } catch {
    return undefined
  }
}

// A signed token for one purpose. `audience` says what it is for, and a token only reads as that, so a code can't be used as an access
// token or a session as either. Used by the agent sign-in (lib/auth/oauth.ts).
export const signFor = (audience: string, subject: string, seconds: number, claims: Record<string, unknown> = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(secret())

export async function readFor(audience: string, token: string | undefined) {
  if (!token) return undefined
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER, audience, algorithms: ["HS256"] })
    return payload
  } catch {
    return undefined
  }
}

// What a person, or an agent for them, was shown before agreeing to move money: which strategy, which action, the revision the strategy was at and
// a digest of what was asked. Applying it needs the token back, and is refused if any of it is different or the strategy has moved on, so what is
// done is what was shown, and a token used once can't be used again.
export type PreviewClaims = { ownerId: string; strategyId: string; action: string; revision: number; digest: string }

const PREVIEW_MINUTES = 10

export const signPreview = ({ ownerId, strategyId, action, revision, digest }: PreviewClaims) =>
  new SignJWT({ sid: strategyId, act: action, rev: revision, dig: digest })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(ownerId)
    .setIssuer(ISSUER)
    .setAudience("preview")
    .setIssuedAt()
    .setExpirationTime(`${PREVIEW_MINUTES}m`)
    .sign(secret())

export async function readPreview(token: string): Promise<PreviewClaims | undefined> {
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER, audience: "preview", algorithms: ["HS256"] })
    const { sub, sid, act, rev, dig } = payload
    if (!sub || typeof sid !== "string" || typeof act !== "string" || typeof rev !== "number" || typeof dig !== "string") return undefined
    return { ownerId: sub, strategyId: sid, action: act, revision: rev, digest: dig }
  } catch {
    return undefined
  }
}
