import { AgentAppError, waitSignal } from "./agent-app";
import { modelKeyHeader, SANDWORM_TOKEN_HEADER } from "./agent-app.constants";

// What designing a strategy needs: a token to act as the person with, their login on Sandworm, the idea and the model they chose
export type AgentDesignAsk = {
  token: string;
  sandwormToken: string;
  modelKey?: string;
  idea: string;
  model: string;
  // Aborted when the person stops the design
  stop?: AbortSignal;
};

async function errorOf(response: Response) {
  const body: unknown = await response.json().catch(() => undefined);
  const said =
    body && typeof body === "object" && "error" in body
      ? body.error
      : undefined;
  return typeof said === "string"
    ? said
    : `The agent answered ${response.status}`;
}

// Each whole line of the body as it arrives. A line split across two chunks is joined first.
async function* linesOf(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of body) {
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    yield* lines;
  }
  yield pending + decoder.decode();
}

const parsed = (line: string): unknown => {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
};

/// The agent designing a strategy, as the raw steps it streams, one a line. They are not checked here: whoever reads them checks each.
/// Not reaching the agent, or a refusal, is an AgentAppError, so the design can fall back on the idea's own words.
export async function* streamAgentDesign(
  baseUrl: string,
  ask: AgentDesignAsk,
  send: typeof fetch = fetch
): AsyncGenerator<unknown> {
  const { token, sandwormToken, modelKey, idea, model, stop } = ask;
  const response = await send(`${baseUrl}/design`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [SANDWORM_TOKEN_HEADER]: sandwormToken,
      ...modelKeyHeader(modelKey),
    },
    body: JSON.stringify({ idea, model }),
    signal: waitSignal(stop),
  }).catch((error: unknown) => {
    throw new AgentAppError(
      `The agent could not be reached: ${error instanceof Error ? error.message : String(error)}`
    );
  });
  if (!response.ok || !response.body)
    throw new AgentAppError(await errorOf(response), response.status);

  for await (const line of linesOf(response.body)) {
    if (!line.trim()) continue;
    const event = parsed(line);
    if (event !== undefined) yield event;
  }
}
