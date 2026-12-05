import { z } from "zod";

import { CONNECT_TIMEOUT_MS } from "@/infrastructure/network/public-dns";

// OpenRouter's routes for making and removing keys. They are called with a management key, which can't call a model itself.
const KEYS_URL = "https://openrouter.ai/api/v1/keys";

// The key itself is told once, here, and can't be read again
const createdSchema = z.object({
  key: z.string().min(1),
  data: z.object({ hash: z.string().min(1) }),
});

export type CreatedKey = { key: string; hash: string };

const buildHeaders = (managementKey: string) => ({
  Authorization: `Bearer ${managementKey}`,
  "Content-Type": "application/json",
});

/// A new key that can spend `limitUsd` and no more. The limit is never reset, so it is spent once.
export async function createKey(
  managementKey: string,
  { name, limitUsd }: { name: string; limitUsd: number },
  send: typeof fetch = fetch
): Promise<CreatedKey> {
  const response = await send(KEYS_URL, {
    method: "POST",
    headers: buildHeaders(managementKey),
    body: JSON.stringify({ name, limit: limitUsd }),
    signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`OpenRouter would not make a key: ${response.status}`);

  const body: unknown = await response.json();
  const { key, data } = createdSchema.parse(body);
  return { key, hash: data.hash };
}

export async function deleteKey(
  managementKey: string,
  hash: string,
  send: typeof fetch = fetch
) {
  const response = await send(`${KEYS_URL}/${hash}`, {
    method: "DELETE",
    headers: buildHeaders(managementKey),
    signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`OpenRouter would not remove a key: ${response.status}`);
}
