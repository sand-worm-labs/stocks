import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import {
  materialOf,
  type ResearchSteps,
  runResearch,
  type Search,
} from "../workflows/research-workflow";
import { readToolAnswer } from "../mcp/tool-answer";
import type { Executable } from "./with-execute";

export const RESEARCH_TOOL = "research";

const NOTHING_FOUND =
  "The searches found nothing. Say so, and don't answer from memory.";

/// The web search tool as the workflow calls it, with each answer headed by what was asked
export function searchWith(tool: object): Search {
  const { execute } = tool as Executable;
  return async query => {
    if (!execute) throw new Error("There is no web search");
    const answered = await execute({ query } as never, {} as never);
    const { text, isError } = readToolAnswer(answered);
    if (isError) throw new Error("The search failed");
    return `Searched: ${query}\n${text}`;
  };
}

function report(pages: string[], gaps: string[]) {
  const missing = gaps.length
    ? `Still missing, say so in your answer: ${gaps.join("; ")}.`
    : "What was found answers the question.";
  return `${missing}\n\n${materialOf(pages)}`;
}

export function researchTool(steps: ResearchSteps) {
  return createTool({
    id: RESEARCH_TOOL,
    description:
      "Research a question on the web: it plans the searches, runs them, judges what came back and searches for what is missing. Call it once for a research request, never for an ordinary question.",
    inputSchema: z.object({
      question: z
        .string()
        .min(1)
        .describe("What the person wants to know, with what they said matters"),
    }),
    execute: async ({ question }) => {
      const { pages, gaps } = await runResearch(steps, question);
      if (!pages.length) return NOTHING_FOUND;
      return report(pages, gaps);
    },
  });
}
