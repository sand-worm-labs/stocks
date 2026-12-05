import { compactDecrypt, CompactEncrypt } from "jose";
import { createHash } from "node:crypto";

import { type SandwormLogin, type SandwormToken } from "./sandworm-login";
import { settings } from "@/config/settings";

// Read when it is needed, as for the session. The key is made from the same secret, so there is nothing more to keep.
function key() {
  const value = settings().auth.secret;
  if (!value || value.length < 32)
    throw new Error(
      "AUTH_SECRET must be set to a random string of 32 characters or more"
    );
  return createHash("sha256").update(`sandworm-token:${value}`).digest();
}

// Anything that is a login to a person's account is sealed, not just signed: it is kept in the database and, for a few minutes while they
// are sent to Sandworm and back, in a cookie, and neither may be readable.
export async function seal(value: unknown) {
  return new CompactEncrypt(new TextEncoder().encode(JSON.stringify(value)))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(key());
}

export async function open<T>(
  sealed: string | undefined
): Promise<T | undefined> {
  if (!sealed) return undefined;
  try {
    const { plaintext } = await compactDecrypt(sealed, key());
    return JSON.parse(new TextDecoder().decode(plaintext)) as T;
  } catch {
    return undefined;
  }
}

export const sealSandwormLogin = (login: SandwormLogin) => seal(login);
export const openSandwormLogin = (sealed: string | undefined) =>
  open<SandwormLogin>(sealed);

// A token with no end given is taken to work until Sandworm says otherwise
export const isTokenUsable = (
  token: SandwormToken | undefined,
  now = Date.now()
) =>
  Boolean(token) && (token?.expiresAt === undefined || token.expiresAt > now);
