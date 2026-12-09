import type { IncomingMessage, ServerResponse } from "node:http";

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { createServer } from "./server";
import type { Connect } from "./sandworm";
import { createApi, ApiError } from "./api";

const MAX_BODY = 1_000_000;
const SCOPE = "stocks";
const WELL_KNOWN = "/.well-known/oauth-protected-resource";
// Clients are given either the bare address or the one with /mcp on it; both are this server
const ENDPOINTS = new Set(["/", "/mcp"]);

export type HttpConfig = {
  // Where this server is reached from outside, with no trailing slash
  publicUrl: string;
  // Where the Sandworm Stocks API is, for this server to call
  apiUrl: string;
  // Where a person's browser reaches the web app, which is the sign-in
  webPublicUrl: string;
  fetchImpl?: typeof fetch;
  // How Sandworm's own MCP server is opened, for a test to stand in for it
  connectSandworm?: Connect;
};

const send = (
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
) => {
  response
    .writeHead(status, { "Content-Type": "application/json", ...headers })
    .end(JSON.stringify(body));
};

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Error("Too large");
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

// The path an address adds after the host: none for the bare address
const suffixOf = (endpoint: string) => (endpoint === "/" ? "" : endpoint);

// How a client of this server finds out where to sign in (RFC 9728): the app is the authorization server, so a person signs in there, in the
// same window they know, and the agent is given a token of its own. The resource is the address the client connected to, as a client
// refuses metadata that names another one.
const describeProtectedResource = (
  { publicUrl, webPublicUrl }: HttpConfig,
  endpoint: string
) => ({
  resource: `${publicUrl}${suffixOf(endpoint)}`,
  authorization_servers: [webPublicUrl],
  bearer_methods_supported: ["header"],
  scopes_supported: [SCOPE],
});

// The standard answer to a request that isn't signed in: 401, and where to read how to sign in to the address it was sent to
const sendUnauthorized = (
  response: ServerResponse,
  config: HttpConfig,
  endpoint: string,
  reason: string
) =>
  send(
    response,
    401,
    { error: reason },
    {
      "WWW-Authenticate": `Bearer resource_metadata="${config.publicUrl}${WELL_KNOWN}${suffixOf(endpoint)}"`,
    }
  );

// A connection that closes before it is answered is a caller who stopped: their calls to the app are given up
function abortWhenCallerLeaves(response: ServerResponse) {
  const left = new AbortController();
  response.on("close", () => {
    if (!response.writableFinished) left.abort();
  });
  return left.signal;
}

// One request, answered on its own (no session is kept), as whoever the token is for. The app is what knows who that is, so the token is
// checked there first: one that is missing, wrong or has run out is answered with the standard 401, and the agent signs in again or refreshes.
async function handleMcp(
  request: IncomingMessage,
  response: ServerResponse,
  config: HttpConfig,
  endpoint: string
) {
  const token = request.headers.authorization?.replace(/^Bearer /i, "");
  if (!token)
    return sendUnauthorized(
      response,
      config,
      endpoint,
      "Sign in to Sandworm Stocks"
    );

  const callerLeft = abortWhenCallerLeaves(response);
  const api = createApi(config.apiUrl, token, config.fetchImpl, callerLeft);
  try {
    await api.get("/oauth/whoami");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      return sendUnauthorized(
        response,
        config,
        endpoint,
        "That sign-in isn't valid any more"
      );
    return send(response, 502, {
      error: "The Sandworm Stocks app could not be reached",
    });
  }

  const body = await readJson(request).catch(() => undefined);
  if (body === undefined)
    return send(response, 400, { error: "Send a JSON-RPC message" });

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  response.on("close", () => void transport.close());
  await createServer(api, token, config.connectSandworm).connect(transport);
  await transport.handleRequest(request, response, body);
}

// The metadata for one address: the well-known path with nothing after it is the bare address's, with /mcp after it the /mcp one's
function sendMetadata(
  response: ServerResponse,
  config: HttpConfig,
  pathname: string
) {
  const endpoint = pathname.slice(WELL_KNOWN.length) || "/";
  if (!ENDPOINTS.has(endpoint))
    return send(response, 404, { error: "Not found" });
  return send(response, 200, describeProtectedResource(config, endpoint), {
    "Access-Control-Allow-Origin": "*",
  });
}

export function createHandler(config: HttpConfig) {
  return (request: IncomingMessage, response: ServerResponse) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");

    if (pathname === "/health") return send(response, 200, { ok: true });
    if (pathname.startsWith(WELL_KNOWN))
      return sendMetadata(response, config, pathname);
    if (!ENDPOINTS.has(pathname))
      return send(response, 404, { error: "Not found" });
    if (request.method !== "POST")
      return send(response, 405, { error: "Use POST" });

    handleMcp(request, response, config, pathname).catch(error => {
      console.error(error);
      if (!response.headersSent)
        send(response, 500, { error: "Something went wrong on our side" });
    });
  };
}
