import { Agent } from "@mastra/core/agent";
import type { z } from "zod";

import type { Config } from "../../config";
import { modelFor, type ModelChoice, providerOptionsFor } from "../model";

export type Asking = { config: Config; run: ModelChoice; signal: AbortSignal };

type Question<Shape extends z.ZodType> = {
  name: string;
  instructions: string;
  prompt: string;
  schema: Shape;
};

/// One question to the person's own model, answered in a given shape. It has no tools.
export async function askForObject<Shape extends z.ZodType>(
  { config, run, signal }: Asking,
  { name, instructions, prompt, schema }: Question<Shape>
): Promise<z.infer<Shape>> {
  const today = new Date().toISOString().slice(0, 10);
  const asked = new Agent({
    id: name,
    name,
    instructions: `${instructions} Today is ${today}.`,
    model: modelFor(config, run),
  });
  const { object } = await asked.generate(prompt, {
    abortSignal: signal,
    providerOptions: providerOptionsFor(run),
    // Written into the prompt, since not every model a person picks takes a response format
    structuredOutput: { schema, jsonPromptInjection: true },
  });
  return schema.parse(object);
}
