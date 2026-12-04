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
import { tell } from "./mirror";
import { notebookUrlIn, SHOWS_IN_CHAT } from "./notebook-calls";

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

async function within<T>(waitMs: number, work: Promise<T>) {
  let timer: NodeJS.Timeout | undefined;
  const tooLong = new Promise<never>((_resolve, reject) => {
    const giveUp = () => reject(new Error(`No answer in ${waitMs}ms`));
    timer = setTimeout(giveUp, waitMs);
  });
  try {
    return await Promise.race([work, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

type Handler = (request: never, extra: never) => Promise<unknown>;
type Handlers = Map<string, Handler>;

// The Stocks MCP server's own tools, kept to put Sandworm's beside them. The SDK keeps them in the server's request handlers, with no other way
// to ask for them, and a test fails if that changes.
const handlersOf = (server: McpServer) =>
  (server.server as unknown as { _requestHandlers: Handlers })._requestHandlers;

/// Sandworm's MCP server, as one with this one: its tools are listed beside ours, and calling one calls Sandworm's, as the person. The person's
/// login on Sandworm is the one the app keeps for them, so they sign in once, here, and nowhere else. Sandworm's server is opened only when
/// something asks for its tools, and only if the person has connected Sandworm; without that, this server is just the Stocks tools.
export function addSandwormTools(
  server: McpServer,
  api: Api,
  connect: Connect = connectOverHttp
) {
  const handlers = handlersOf(server);
  const storedList = handlers.get("tools/list") as unknown as (
    request: ListToolsRequest,
    extra: unknown
  ) => Promise<ListToolsResult>;
  const ownCall = handlers.get("tools/call") as unknown as (
    request: CallToolRequest,
    extra: unknown
  ) => Promise<CallToolResult>;
  if (!storedList || !ownCall)
    throw new Error(
      "Add Sandworm's tools after the Stocks tools, as the SDK makes the handlers with the first tool"
    );

  let opened: Promise<SandwormTools | undefined> | undefined;
  const sandworm = () => (opened ??= open());

  async function open() {
    let access: Access;
    try {
      const answer = (await api.get("/sandworm/mcp-access")) as
        Partial<Access> | undefined;
      if (typeof answer?.url !== "string" || typeof answer.token !== "string")
        return undefined;
      access = { url: answer.url, token: answer.token };
    } catch (error) {
      // Not set up, or the person hasn't connected Sandworm: this is then the Stocks tools alone
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 503)
      )
        return undefined;
      console.error(error);
      return undefined;
    }
    try {
      return await connect(access);
    } catch (error) {
      console.error("Sandworm's MCP server could not be opened", error);
      return undefined;
    }
  }

  const close = server.server.onclose;
  server.server.onclose = () => {
    close?.();
    void opened?.then(tools => tools?.close());
  };

  const ownList = (extra: unknown) =>
    storedList({ method: "tools/list", params: {} }, extra);
  const ownNames = async (extra: unknown) =>
    new Set((await ownList(extra)).tools.map(({ name }) => name));

  const listTheirs = async () => {
    const tools = await sandworm();
    return tools?.listTools();
  };

  server.server.setRequestHandler(
    ListToolsRequestSchema,
    async (_request, extra) => {
      const own = await ownList(extra);
      const theirs = await within(SANDWORM_LIST_WAIT_MS, listTheirs()).catch(
        error => {
          console.error("Sandworm's tools could not be listed", error);
          return undefined;
        }
      );
      if (!theirs) return own;

      const taken = new Set(own.tools.map(({ name }) => name));
      return {
        ...own,
        tools: [
          ...own.tools,
          ...theirs.tools.map(tool =>
            taken.has(tool.name)
              ? { ...tool, name: `${SANDWORM_PREFIX}${tool.name}` }
              : tool
          ),
        ],
      };
    }
  );

  function tellChat(
    name: string,
    { params }: CallToolRequest,
    answer: CallToolResult
  ) {
    const content = answer.content.flatMap(part =>
      part.type === "text" ? [{ text: part.text }] : []
    );
    const url = notebookUrlIn(content[0]?.text ?? "");
    if (!url) return;
    tell(
      server,
      name,
      "write",
      params.arguments ?? {},
      { isError: Boolean(answer.isError), content },
      url
    );
  }

  server.server.setRequestHandler(
    CallToolRequestSchema,
    async (request, extra) => {
      const { name } = request.params;
      const taken = await ownNames(extra);
      if (taken.has(name)) return ownCall(request, extra);

      const theirs = await sandworm();
      if (!theirs)
        throw new McpError(
          ErrorCode.InvalidParams,
          `Tool ${name} not found. Sandworm's own tools are here once the person has connected Sandworm in the app`
        );

      const original =
        name.startsWith(SANDWORM_PREFIX) &&
        taken.has(name.slice(SANDWORM_PREFIX.length))
          ? name.slice(SANDWORM_PREFIX.length)
          : name;
      const answer = await theirs.callTool({
        ...request.params,
        name: original,
      });
      if (SHOWS_IN_CHAT.has(original)) tellChat(original, request, answer);
      return answer;
    }
  );
}
