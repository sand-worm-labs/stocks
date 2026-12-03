import { Agent } from "@mastra/core/agent";

import type { Config } from "../config";
import { logger } from "../log";
import { modelFor, providerOptionsFor, type ModelChoice } from "../model";
import type { Emit } from "./events";
import { DESIGN_INSTRUCTIONS, ideaMessage } from "./instructions";
import { readMarket, type MarketStock } from "./market";
import { designTools } from "./tools";

const log = logger("design");

// `token` is the person's login to the app, which the stocks on Base are read with
export type DesignRun = ModelChoice & {
  requestId: string;
  idea: string;
  token: string;
};

// The stocks on Base, read once a run when a tool first asks. A failed read is asked again by the next tool.
function marketOnce(config: Config, token: string) {
  let read: Promise<MarketStock[]> | undefined;
  return () => {
    read ??= readMarket(config.apiUrl, token).catch((error: unknown) => {
      read = undefined;
      log.warn("Couldn't read the stocks on Base", {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
    return read;
  };
}

/// Designs a strategy from the idea, passing each word and step to `emit` as
/// it happens. The steps come from the tools as the model calls them, so they
/// arrive between its words, in the order it worked. Ends with `done`; a
/// failure is thrown, for the route to say.
export async function runDesign(
  config: Config,
  run: DesignRun,
  emit: Emit,
  signal: AbortSignal
) {
  const startedAt = Date.now();
  log.info("Designing", { requestId: run.requestId, model: run.model });

  const agent = new Agent({
    id: "stocks-designer",
    name: "Strategy designer",
    instructions: DESIGN_INSTRUCTIONS,
    model: modelFor(config, run),
    tools: designTools(emit, marketOnce(config, run.token)),
  });
  const output = await agent.stream(ideaMessage(run.idea), {
    maxSteps: config.maxSteps,
    abortSignal: signal,
    providerOptions: providerOptionsFor(run),
  });

  for await (const chunk of output.fullStream) {
    if (chunk.type === "text-delta")
      emit({ type: "text", text: chunk.payload.text });
    if (chunk.type === "error") throw chunk.payload.error;
  }

  log.info("Designed", {
    requestId: run.requestId,
    ms: Date.now() - startedAt,
  });
  emit({ type: "done" });
}
