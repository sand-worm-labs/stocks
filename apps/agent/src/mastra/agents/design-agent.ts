import { Agent } from "@mastra/core/agent";

import type { Config } from "../../config";
import { logger } from "../../lib/log";
import { modelFor, providerOptionsFor, type ModelChoice } from "../model";
import type { Emit } from "../tools/design-events";
import { designInstructions, buildIdeaMessage } from "../instructions/design";
import { connectSearch } from "../tools/web-search";
import { readMarket, type MarketStock } from "../../lib/market";
import { createDesignTools } from "../tools/design-tools";

const log = logger("design");

// `token` is the person's login to the app, which the stocks on Base are read with
export type DesignRun = ModelChoice & {
  requestId: string;
  idea: string;
  token: string;
};

// The stocks on Base, read once a run when a tool first asks. A failed read is asked again by the next tool.
function createMarketReader(config: Config, token: string) {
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

type Web = Awaited<ReturnType<typeof connectSearch>>;

// The agent for one run: its own tools for the person's login, and web search when there is any
function createDesigner(config: Config, run: DesignRun, web: Web, emit: Emit) {
  const canSearch = Object.keys(web.tools).length > 0;
  const tools = createDesignTools(emit, createMarketReader(config, run.token));
  return new Agent({
    id: "stocks-designer",
    name: "Strategy designer",
    description: "Designs a strategy from one person's idea, step by step.",
    defaultOptions: { maxSteps: config.maxSteps },
    instructions: designInstructions(canSearch),
    model: modelFor(config, run),
    tools: { ...tools, ...web.tools },
  });
}

type Stream = Awaited<ReturnType<Agent["stream"]>>;

// The model's words as they arrive; its failure is thrown
async function emitWords(output: Stream, emit: Emit) {
  for await (const chunk of output.fullStream) {
    if (chunk.type === "text-delta")
      emit({ type: "text", text: chunk.payload.text });
    if (chunk.type === "error") throw chunk.payload.error;
  }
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

  const web = await connectSearch(config, run.requestId);
  try {
    const designer = createDesigner(config, run, web, emit);
    const output = await designer.stream(buildIdeaMessage(run.idea), {
      abortSignal: signal,
      providerOptions: providerOptionsFor(run),
    });
    await emitWords(output, emit);
    // A stopped stream just ends, and must not be told as a finished design
    signal.throwIfAborted();
  } finally {
    await web.close();
  }

  log.info("Designed", {
    requestId: run.requestId,
    ms: Date.now() - startedAt,
  });
  emit({ type: "done" });
}
