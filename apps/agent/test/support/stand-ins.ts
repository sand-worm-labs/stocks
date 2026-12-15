import { createTool } from "@mastra/core/tools";
import { MCPServer } from "@mastra/mcp";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";

// The model and the Stocks MCP, stood in for, so a whole message can be answered with nothing paid for and nothing outside

export type ModelCall = {
  // The model asked for, as OpenRouter names it
  model: string;
  system: string;
  // What the person, or a lead handing work over, said in this run
  prompt: string;
  tools: string[];
  // "none" once the model may call no more tools
  toolChoice?: unknown;
  // What the tools have answered so far in this run, oldest first
  results: string[];
};

export type ModelTurn =
  | { text: string }
  | { tool: string; args: Record<string, unknown> }
  // The provider says no: out of credit, over the key's limit, or down
  | { status: number; refusal: string };

export type Script = (call: ModelCall) => ModelTurn;

type Message = { role: string; content: unknown };
type Request = {
  model: string;
  messages: Message[];
  tools?: { function: { name: string } }[];
  tool_choice?: unknown;
  stream?: boolean;
};

const textOf = (content: unknown) =>
  typeof content === "string" ? content : JSON.stringify(content);

async function bodyOf(request: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString()) as Request;
}

const textsOf = (messages: Message[], role: string) =>
  messages
    .filter(message => message.role === role)
    .map(({ content }) => textOf(content));

function callOf({
  model,
  messages,
  tools = [],
  tool_choice,
}: Request): ModelCall {
  return {
    model,
    system: textsOf(messages, "system").join("\n"),
    prompt: textsOf(messages, "user").join("\n"),
    tools: tools.map(each => each.function.name),
    toolChoice: tool_choice,
    results: textsOf(messages, "tool"),
  };
}

const toolCallOf = (turn: { tool: string; args: object }, id: number) => ({
  index: 0,
  id: `call-${id}`,
  type: "function",
  function: { name: turn.tool, arguments: JSON.stringify(turn.args) },
});

// One turn as an OpenAI-compatible server answers it, whole or streamed
function replyOf(
  turn: Exclude<ModelTurn, { status: number }>,
  id: number,
  isStreamed: boolean
) {
  const isText = "text" in turn;
  const message = isText
    ? { role: "assistant", content: turn.text }
    : {
        role: "assistant",
        content: null,
        tool_calls: [toolCallOf(turn, id)],
      };
  const finish = isText ? "stop" : "tool_calls";
  const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 };
  const head = { id: `chat-${id}`, created: 0, model: "stand-in" };
  if (!isStreamed) {
    const choices = [{ index: 0, message, finish_reason: finish }];
    return {
      type: "application/json",
      body: JSON.stringify({ ...head, choices, usage }),
    };
  }
  const chunks = [
    { ...head, choices: [{ index: 0, delta: message, finish_reason: null }] },
    {
      ...head,
      choices: [{ index: 0, delta: {}, finish_reason: finish }],
      usage,
    },
  ];
  const events = chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`);
  return {
    type: "text/event-stream",
    body: `${events.join("")}data: [DONE]\n\n`,
  };
}

const stocksTool = (name: string, answered: string, isReadOnly: boolean) =>
  createTool({
    id: name,
    description: `Stand-in for ${name}`,
    inputSchema: z.object({ strategyId: z.string().optional() }).loose(),
    mcp: { annotations: { readOnlyHint: isReadOnly } },
    execute: async () => answered,
  });

export async function standIns(script: Script) {
  const calls: ModelCall[] = [];
  const mcp = new MCPServer({
    name: "stocks",
    version: "1.0.0",
    tools: {
      get_status: stocksTool("get_status", "A draft at the rules stage", true),
      add_rule: stocksTool("add_rule", "Added the rule", false),
    },
  });

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname === "/mcp") {
      void mcp.startHTTP({
        url,
        httpPath: "/mcp",
        req: request,
        res: response,
      });
      return;
    }
    void bodyOf(request).then(body => {
      const call = callOf(body);
      calls.push(call);
      const turn = script(call);
      if ("status" in turn) {
        const error = { code: turn.status, message: turn.refusal };
        response.writeHead(turn.status, {
          "Content-Type": "application/json",
        });
        response.end(JSON.stringify({ error }));
        return;
      }
      const reply = replyOf(turn, calls.length, Boolean(body.stream));
      response.writeHead(200, { "Content-Type": reply.type });
      response.end(reply.body);
    });
  });
  await new Promise<void>(resolve => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://localhost:${port}`;

  const close = async () => {
    await mcp.close();
    server.closeAllConnections();
    server.close();
  };
  return { calls, mcpUrl: `${base}/mcp`, modelUrl: `${base}/v1`, close };
}
