import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import type {
  CallToolRequest,
  CallToolResult,
  ListToolsRequest,
  ListToolsResult,
} from "@modelcontextprotocol/sdk/types.js";

import { ApiError, type Api } from "./api";
import { reportCallToChat } from "./mirror";
import { findNotebookUrl, SHOWS_IN_CHAT } from "./notebook-calls";

// What this needs of Sandworm's MCP server: its tools, and to call one
export type SandwormTools = {
  listTools(): Promise<ListToolsResult>;
  callTool(params: CallToolRequest["params"]): Promise<CallToolResult>;
  close(): Promise<void>;
};
type Access = { url: string; token: string };
export type Connect = (access: Access) => Promise<SandwormTools>;

const connectOverHttp: Connect = async ({ url, token }) => {
  const client = new Client({ name: "sandworm-stocks", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    })
  );
  return client as unknown as SandwormTools;
};

// A Sandworm tool that has the name of one of ours is told apart by this in front of it
export const SANDWORM_PREFIX = "sandworm_";

// Sandworm's server is somebody else's: when it hangs, the Stocks tools are still listed. Under the 60 seconds a client waits for the
// list, and well over the few seconds it normally takes.
export const SANDWORM_LIST_WAIT_MS = 30_000;

async function withTimeout<T>(waitMs: number, work: Promise<T>) {
  let timer: NodeJS.Timeout | undefined;
  const tooLong = new Promise<never>((_resolve, reject) => {
    const rejectAsTooLong = () => reject(new Error(`No answer in ${waitMs}ms`));
    timer = setTimeout(rejectAsTooLong, waitMs);
  });
  try {
    return await Promise.race([work, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

type Handler = (request: never, extra: never) => Promise<unknown>;
type Handlers = Map<string, Handler>;

// The Stocks tools as they were before Sandworm's were put beside them
type OwnTools = {
  list: (extra: unknown) => Promise<ListToolsResult>;
  listNames: (extra: unknown) => Promise<Set<string>>;
  call: (request: CallToolRequest, extra: unknown) => Promise<CallToolResult>;
};
type GetSandworm = () => Promise<SandwormTools | undefined>;

// The SDK keeps the tools in the server's request handlers, with no other way to ask for them, and a test fails if that changes.
const getRequestHandlers = (server: McpServer) =>
  (server.server as unknown as { _requestHandlers: Handlers })._requestHandlers;

function getOwnTools(server: McpServer): OwnTools {
  const handlers = getRequestHandlers(server);
  const storedList = handlers.get("tools/list") as unknown as (
    request: ListToolsRequest,
    extra: unknown
  ) => Promise<ListToolsResult>;
  const call = handlers.get("tools/call") as unknown as OwnTools["call"];
  if (!storedList || !call)
    throw new Error(
      "Add Sandworm's tools after the Stocks tools, as the SDK makes the handlers with the first tool"
    );

  const list = (extra: unknown) =>
    storedList({ method: "tools/list", params: {} }, extra);
  const listNames = async (extra: unknown) => {
    const { tools } = await list(extra);
    return new Set(tools.map(({ name }) => name));
  };
  return { list, listNames, call };
}

async function readAccess(api: Api): Promise<Access | undefined> {
  try {
    const answer = (await api.get("/sandworm/mcp-access")) as
      Partial<Access> | undefined;
    if (typeof answer?.url !== "string" || typeof answer.token !== "string")
      return undefined;
    return { url: answer.url, token: answer.token };
  } catch (error) {
    // Not set up, or the person hasn't connected Sandworm: this is then the Stocks tools alone
    const isNotConnected =
      error instanceof ApiError &&
      (error.status === 401 || error.status === 503);
    if (!isNotConnected) console.error(error);
    return undefined;
  }
}

async function openSandworm(api: Api, connect: Connect) {
  const access = await readAccess(api);
  if (!access) return undefined;
  try {
    return await connect(access);
  } catch (error) {
    console.error("Sandworm's MCP server could not be opened", error);
    return undefined;
  }
}

// Opened once, the first time it is asked for, and closed with the server
function createSandwormOpener(
  server: McpServer,
  api: Api,
  connect: Connect
): GetSandworm {
  let opened: Promise<SandwormTools | undefined> | undefined;
  const close = server.server.onclose;
  server.server.onclose = () => {
    close?.();
    void opened?.then(tools => tools?.close());
  };
  return () => (opened ??= openSandworm(api, connect));
}

async function listSandwormTools(getSandworm: GetSandworm) {
  const sandworm = await getSandworm();
  return sandworm?.listTools();
}

async function listAllTools(
  ownTools: OwnTools,
  getSandworm: GetSandworm,
  extra: unknown
) {
  const own = await ownTools.list(extra);
  const listing = listSandwormTools(getSandworm);
  const theirs = await withTimeout(SANDWORM_LIST_WAIT_MS, listing).catch(
    error => {
      console.error("Sandworm's tools could not be listed", error);
      return undefined;
    }
  );
  if (!theirs) return own;

  const taken = new Set(own.tools.map(({ name }) => name));
  const prefixed = theirs.tools.map(tool =>
    taken.has(tool.name)
      ? { ...tool, name: `${SANDWORM_PREFIX}${tool.name}` }
      : tool
  );
  return { ...own, tools: [...own.tools, ...prefixed] };
}

// A call that changed a notebook is told to the strategy's chat, so the notebook can be drawn there
function reportNotebookCall(
  server: McpServer,
  name: string,
  { params }: CallToolRequest,
  answer: CallToolResult
) {
  const content = answer.content.flatMap(part =>
    part.type === "text" ? [{ text: part.text }] : []
  );
  const notebookUrl = findNotebookUrl(content[0]?.text ?? "");
  if (!notebookUrl) return;
  const outcome = { isError: Boolean(answer.isError), content };
  const input = params.arguments ?? {};
  reportCallToChat(server, {
    name,
    kind: "write",
    input,
    outcome,
    notebookUrl,
  });
}

// The name Sandworm knows the tool by: without the prefix, when the prefix was put there by this server
function toSandwormName(name: string, ownNames: Set<string>) {
  if (!name.startsWith(SANDWORM_PREFIX)) return name;
  const unprefixed = name.slice(SANDWORM_PREFIX.length);
  return ownNames.has(unprefixed) ? unprefixed : name;
}

/// Sandworm's MCP server, as one with this one: its tools are listed beside ours, and calling one calls Sandworm's, as the person. The person's
/// login on Sandworm is the one the app keeps for them, so they sign in once, here, and nowhere else. Sandworm's server is opened only when
/// something asks for its tools, and only if the person has connected Sandworm; without that, this server is just the Stocks tools.
export function addSandwormTools(
  server: McpServer,
  api: Api,
  connect: Connect = connectOverHttp
) {
  const ownTools = getOwnTools(server);
  const getSandworm = createSandwormOpener(server, api, connect);

  server.server.setRequestHandler(ListToolsRequestSchema, (_request, extra) =>
    listAllTools(ownTools, getSandworm, extra)
  );

  server.server.setRequestHandler(
    CallToolRequestSchema,
    async (request, extra) => {
      const { name } = request.params;
      const ownNames = await ownTools.listNames(extra);
      if (ownNames.has(name)) return ownTools.call(request, extra);

      const sandworm = await getSandworm();
      if (!sandworm)
        throw new McpError(
          ErrorCode.InvalidParams,
          `Tool ${name} not found. Sandworm's own tools are here once the person has connected Sandworm in the app`
        );

      const original = toSandwormName(name, ownNames);
      const answer = await sandworm.callTool({
        ...request.params,
        name: original,
      });
      if (SHOWS_IN_CHAT.has(original))
        reportNotebookCall(server, original, request, answer);
      return answer;
    }
  );
}
