import { Agent, type AgentConfig, type ToolsInput } from "@mastra/core/agent";
import type { z } from "zod";

import type { Config } from "../../config";
import { modelFor, type ModelChoice, providerOptionsFor } from "../model";

export type Asking = { config: Config; run: ModelChoice; signal: AbortSignal };

type Request = {
  name: string;
  instructions: string;
  prompt: string;
};
// `description` is what a lead reads when choosing whom to hand work to
type Role = Pick<Request, "name" | "instructions"> & { description?: string };

type Question<Shape extends z.ZodType> = Request & { schema: Shape };

/// The person's own model, told today's date, with only the tools it is given
export function answererFor(
  { config, run }: Asking,
  { name, instructions, description }: Role,
  tools: ToolsInput = {},
  defaultOptions: AgentConfig["defaultOptions"] = {}
) {
  const today = new Date().toISOString().slice(0, 10);
  return new Agent({
    id: name,
    name,
    description,
    instructions: `${instructions} Today is ${today}.`,
    model: modelFor(config, run),
    tools,
    defaultOptions,
  });
}

/// One question to the person's own model, answered in a given shape
export async function askForObject<Shape extends z.ZodType>(
  asking: Asking,
  question: Question<Shape>
): Promise<z.infer<Shape>> {
  const { prompt, schema } = question;
  const answerer = answererFor(asking, question);
  const { object } = await answerer.generate(prompt, {
    abortSignal: asking.signal,
    providerOptions: providerOptionsFor(asking.run),
    // Written into the prompt, since not every model a person picks takes a response format
    structuredOutput: { schema, jsonPromptInjection: true },
  });
  return schema.parse(object);
}

/// One request to the person's own model, answered in plain text
export async function askForText(asking: Asking, request: Request) {
  const answerer = answererFor(asking, request);
  const { text } = await answerer.generate(request.prompt, {
    abortSignal: asking.signal,
    providerOptions: providerOptionsFor(asking.run),
  });
  return text.trim();
}
