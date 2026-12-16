import { decodeJwt } from "jose";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

import { settings } from "@/config/settings";
import { CONNECT_TIMEOUT_MS } from "@/infrastructure/network/public-dns";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

import type { SandwormLogin } from "./sandworm-login";
import { open, seal } from "./sandworm-token";

// "Sign in with Sandworm": the person is sent to Sandworm, signs in there however they like (Google, GitHub, a wallet), says yes, and is sent
// back with a one-time code that is swapped, with our secret, for their login on Sandworm. This is how Stocks gets it when it has none, or
// Sandworm no longer takes the one it has.

export const CONNECT_COOKIE = "sw_connect";
export const CONNECT_MINUTES = 10;

// How it ended, told to the page they land back on as `?sandworm=`, so it can say what happened and what to do next
export const CONNECT_OUTCOME = {
  connected: "connected",
  declined: "declined",
  otherAccount: "other-account",
  failed: "failed",
} as const;
export type ConnectOutcome =
  (typeof CONNECT_OUTCOME)[keyof typeof CONNECT_OUTCOME];

// They said yes on Sandworm while signed in there to another account than the one their wallet signs in to here
class OtherAccountError extends SandwormError {}

export const outcomeOf = (error: unknown): ConnectOutcome =>
  error instanceof OtherAccountError
    ? CONNECT_OUTCOME.otherAccount
    : CONNECT_OUTCOME.failed;

// Kept in a sealed cookie of the browser that started it, so the one that comes back is the one that left
type Started = {
  state: string;
  verifier: string;
  userId: string;
  returnTo: string;
};

const tokenReply = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().nonnegative(),
});

function setUp() {
  const { sandworm, appUrl } = settings();
  const { clientId, clientSecret } = sandworm.oauth;
  if (!sandworm.apiUrl || !appUrl || !clientId || !clientSecret)
    throw new SandwormError(
      "Connecting Sandworm isn't set up here (SANDWORM_API_URL, APP_URL, SANDWORM_OAUTH_CLIENT_ID and _SECRET)",
      503
    );
  return {
    apiUrl: sandworm.apiUrl,
    appUrl,
    clientId,
    clientSecret,
    redirectUri: `${appUrl}/api/auth/sandworm/callback`,
  };
}

// Only a path on this site: anything else would let a link send the person somewhere else once they are connected
export const toSafeReturnPath = (value: string | undefined) =>
  value &&
  value.startsWith("/") &&
  !value.startsWith("//") &&
  !value.includes("\\")
    ? value
    : "/";

const toBase64Url = (bytes: Buffer) => bytes.toString("base64url");

/// Where to send the person, and what to keep in their browser until they come back
export async function startConnect(
  userId: string,
  returnTo: string | undefined
) {
  const { apiUrl, clientId, redirectUri } = setUp();
  const started: Started = {
    state: toBase64Url(randomBytes(16)),
    verifier: toBase64Url(randomBytes(32)),
    userId,
    returnTo: toSafeReturnPath(returnTo),
  };

  const url = new URL(`${apiUrl}/oauth/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set(
    "code_challenge",
    toBase64Url(createHash("sha256").update(started.verifier).digest())
  );
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", started.state);
  return { url: url.toString(), sealed: await seal(started) };
}

/// The page they left, so even a connection that failed brings them back to it
export async function readReturnPath(sealed: string | undefined) {
  const started = await open<Started>(sealed);
  return toSafeReturnPath(started?.returnTo);
}

/// What the person comes back with, checked against what they left with, and swapped for their login on Sandworm. It has to be their own
/// account there: the one who says yes on Sandworm could be signed in to another.
export async function finishConnect(
  params: { code: string; state: string },
  sealed: string | undefined,
  userId: string
) {
  const started = await open<Started>(sealed);
  if (!started || started.state !== params.state || started.userId !== userId)
    throw new SandwormError(
      "That connection didn't start here. Try again",
      400
    );

  const { apiUrl, clientId, clientSecret, redirectUri } = setUp();
  const reply = await fetch(`${apiUrl}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code: params.code,
      code_verifier: started.verifier,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
  }).catch(() => undefined);
  if (!reply?.ok)
    throw new SandwormError(
      "Sandworm didn't accept the connection. Try again",
      reply?.status ?? 502
    );

  const tokens = tokenReply.safeParse(
    await reply.json().catch(() => undefined)
  );
  if (!tokens.success)
    throw new SandwormError("Sandworm's answer wasn't what was expected", 502);

  const { access_token, refresh_token, expires_in } = tokens.data;
  const owner = (() => {
    try {
      return decodeJwt(access_token).sub;
    } catch {
      return undefined;
    }
  })();
  if (owner !== userId)
    throw new OtherAccountError(
      "That is a different Sandworm account from the one you are signed in with here",
      403
    );

  const login: SandwormLogin = {
    access: { value: access_token, expiresAt: Date.now() + expires_in * 1000 },
    refresh: { value: refresh_token },
  };
  return { login, returnTo: started.returnTo };
}
