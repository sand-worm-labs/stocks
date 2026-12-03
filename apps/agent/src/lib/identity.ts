import { createHash } from "node:crypto";
import { z } from "zod";

import {
  ANONYMOUS_ID_LENGTH,
  ANONYMOUS_ID_SALT,
  WHOAMI_TIMEOUT_MS,
} from "../constants";

// The token is missing, wrong or has run out. Said to the chat as "sign in again"; nothing is paid for before it is known.
export class NotSignedIn extends Error {}

const whoamiSchema = z.object({ ownerId: z.string().min(1) });

/// Whose token this is, asked of the API, which is what knows. It is also how a token that is wrong or has run out is found, before any model
/// is paid for.
export async function whoOwns(
  apiUrl: string,
  token: string,
  send: typeof fetch = fetch
): Promise<string> {
  const response = await send(`${apiUrl}/oauth/whoami`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(WHOAMI_TIMEOUT_MS),
  });
  if (response.status === 401) throw new NotSignedIn();
  if (!response.ok)
    throw new Error(
      `The API answered ${response.status} when asked who this is`
    );
  return whoamiSchema.parse(await response.json()).ownerId;
}

/// What the model's provider is told in place of the person: the same string every time for one person, and no way back to who they are
export const anonymousId = (ownerId: string) =>
  createHash("sha256")
    .update(`${ANONYMOUS_ID_SALT}:${ownerId}`)
    .digest("hex")
    .slice(0, ANONYMOUS_ID_LENGTH);
