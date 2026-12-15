import { z } from "zod";

import { AgentAppError, untilAnswered } from "./agent-app";
import {
  buildModelKeyHeader,
  SANDWORM_TOKEN_HEADER,
} from "./agent-app.constants";

// What choosing a basket's stocks needs: a token to act as the person with, their login on Sandworm, what they asked, the
// model, and the stocks the basket holds now
export type AgentBasketAsk = {
  token: string;
  sandwormToken: string;
  modelKey?: string;
  request: string;
  model: string;
  current?: string[];
};

const answerSchema = z.object({
  name: z.string(),
  symbol: z.string(),
  weighting: z.enum(["equal", "liquidity"]),
  symbols: z.array(z.string()),
  note: z.string(),
});

export type AgentBasket = z.infer<typeof answerSchema>;

/// The stocks the agent chose for what was asked. Not reaching it, or a refusal, is an AgentAppError.
export async function askAgentBasket(
  baseUrl: string,
  ask: AgentBasketAsk,
  send: typeof fetch = fetch
): Promise<AgentBasket> {
  const { token, sandwormToken, modelKey, ...body } = ask;
  const response = await send(`${baseUrl}/basket`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      [SANDWORM_TOKEN_HEADER]: sandwormToken,
      ...buildModelKeyHeader(modelKey),
    },
    body: JSON.stringify(body),
    ...untilAnswered(),
  }).catch((error: unknown) => {
    const reason = error instanceof Error ? error.message : String(error);
    throw new AgentAppError(`The agent could not be reached: ${reason}`);
  });
  if (!response.ok)
    throw new AgentAppError(
      `The agent answered ${response.status}`,
      response.status
    );

  const parsed = answerSchema.safeParse(
    await response.json().catch(() => undefined)
  );
  if (!parsed.success)
    throw new AgentAppError(
      "The agent answered, but not in a way that could be read"
    );
  return parsed.data;
}
