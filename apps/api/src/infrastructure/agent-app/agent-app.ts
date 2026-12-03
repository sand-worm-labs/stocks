import { z } from "zod";

import {
  AGENT_APP_WAIT_MS,
  SANDWORM_TOKEN_HEADER,
} from "./agent-app.constants";

// The agent in the app's chat is its own app (apps/agent), so a model that stalls or a crash there can't take this API
// with it. This is the one place it is asked.

export type Turn = { role: "user" | "assistant"; content: string };

// What one message needs to be answered: a token to act as the person with, the chat it is in, the model they chose and
// what was said before. `sandwormToken` is the person's login on Sandworm, which the agent runs the model through: Sandworm
// keeps their key, their spending limit and the model their workspace uses.
export type AgentAppAsk = {
  token: string;
  sandwormToken: string;
  strategyId: string;
  model: string;
  message: string;
  earlier: Turn[];
};

// A step the model asked for that moves money or removes something. It was not done: the person confirms it first.
const proposalSchema = z.object({
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  title: z.string(),
  rows: z.array(z.object({ label: z.string(), value: z.string() })),
});
export type ProposedCall = z.infer<typeof proposalSchema>;

const answerSchema = z.object({
  text: z.string(),
  proposals: z.array(proposalSchema).default([]),
  suggestions: z.array(z.string()).default([]),
});

export type AgentAnswer = {
  text: string;
  proposals: ProposedCall[];
  // What the person could say next, as the model offers it. Empty when it offers nothing.
  suggestions: string[];
};

export class AgentAppError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
  }
}

async function errorOf(response: Response) {
  const body: unknown = await response.json().catch(() => undefined);
  const parsed = z.object({ error: z.string() }).safeParse(body);
  return parsed.success
    ? parsed.data.error
    : `The agent answered ${response.status}`;
}

/// One message to the agent, and what it says back. A refusal or a failure is an AgentAppError, so the chat can fall
/// back to its rules.
export async function askAgentApp(
  baseUrl: string,
  ask: AgentAppAsk,
  send: typeof fetch = fetch
): Promise<AgentAnswer> {
  const { token, sandwormToken, ...body } = ask;
  const response = await send(`${baseUrl}/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [SANDWORM_TOKEN_HEADER]: sandwormToken,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(AGENT_APP_WAIT_MS),
  }).catch((error: unknown) => {
    throw new AgentAppError(
      `The agent could not be reached: ${error instanceof Error ? error.message : String(error)}`
    );
  });
  if (!response.ok)
    throw new AgentAppError(await errorOf(response), response.status);

  const parsed = answerSchema.safeParse(
    await response.json().catch(() => undefined)
  );
  if (!parsed.success)
    throw new AgentAppError(
      "The agent answered, but not in a way that could be read"
    );

  const text = parsed.data.text.trim();
  const { proposals, suggestions } = parsed.data;
  // A step with nothing said about it is still shown, so the answer is only empty when there is neither
  if (!text && !proposals.length)
    throw new AgentAppError("The agent had nothing to say");
  return { text, proposals, suggestions };
}

/// Runs one step the person confirmed, through the agent, as them. What the tool refused with comes back as an AgentAppError, so the
/// person can read why.
export async function runAgentTool(
  baseUrl: string,
  run: { token: string; tool: string; args: Record<string, unknown> },
  send: typeof fetch = fetch
): Promise<string> {
  const { token, tool, args } = run;
  const response = await send(`${baseUrl}/tool`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ tool, args }),
    signal: AbortSignal.timeout(AGENT_APP_WAIT_MS),
  }).catch((error: unknown) => {
    throw new AgentAppError(
      `The agent could not be reached: ${error instanceof Error ? error.message : String(error)}`
    );
  });
  if (!response.ok)
    throw new AgentAppError(await errorOf(response), response.status);

  const parsed = z
    .object({ text: z.string() })
    .safeParse(await response.json().catch(() => undefined));
  return parsed.success ? parsed.data.text : "";
}
