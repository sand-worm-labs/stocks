import { MCPClient } from "@mastra/mcp";

import {
  WEB_SEARCH_CONNECT_TIMEOUT_MS,
  WEB_SEARCH_SERVER_NAME,
  WEB_SEARCH_TIMEOUT_MS,
  WEB_SEARCH_TOOLS,
  WEB_SEARCH_URL,
} from "../../constants";
import { logger } from "../../lib/log";

const log = logger("web-search");

const NO_SEARCH = { tools: {}, close: () => Promise.resolve() };

/// The server's tools that only search and read, out of all it has
export function pickReadingTools<Tool>(tools: Record<string, Tool>) {
  const wanted = WEB_SEARCH_TOOLS.map(
    name => `${WEB_SEARCH_SERVER_NAME}_${name}`
  );
  return Object.fromEntries(
    Object.entries(tools).filter(([name]) => wanted.includes(name))
  );
}

/// Web search for one message. A chat still answers without it, so a missing key or a server that is down gives no tools, not an error.
export async function connectWebSearch(
  apiKey: string | undefined,
  requestId: string
) {
  if (!apiKey) return NO_SEARCH;

  const client = new MCPClient({
    id: `web-${requestId}`,
    servers: {
      [WEB_SEARCH_SERVER_NAME]: {
        url: new URL(WEB_SEARCH_URL),
        requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
        timeout: WEB_SEARCH_TIMEOUT_MS,
        connectTimeout: WEB_SEARCH_CONNECT_TIMEOUT_MS,
      },
    },
    registerProcessHooks: false,
  });

  // A server that can't be reached gives an empty list as often as an error, so both are looked for. The error is not logged: it can
  // carry what was sent, which has the key in it.
  const listed = await client.listTools().catch(() => ({}));
  const tools = pickReadingTools(listed);
  if (Object.keys(tools).length === 0) {
    log.warn("Web search could not be reached", { requestId });
    await client.disconnect().catch(() => undefined);
    return NO_SEARCH;
  }
  return { tools, close: () => client.disconnect() };
}
