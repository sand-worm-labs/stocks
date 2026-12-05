import { Readable } from "node:stream";

import type { FastifyReply } from "fastify";

export const NDJSON_TYPE = "application/x-ndjson";

async function* toJsonLines(items: AsyncIterable<unknown>) {
  for await (const item of items) yield `${JSON.stringify(item)}\n`;
}

/// Sends items as they arrive, one JSON object a line, so the reader can act on each before the last is ready. Proxies are asked not to hold
/// the answer back to send it whole.
export function streamLines(
  reply: FastifyReply,
  items: AsyncIterable<unknown>
) {
  return reply
    .header("Content-Type", NDJSON_TYPE)
    .header("Cache-Control", "no-cache, no-transform")
    .header("X-Accel-Buffering", "no")
    .send(Readable.from(toJsonLines(items)));
}
