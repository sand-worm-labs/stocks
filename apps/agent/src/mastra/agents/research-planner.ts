import { z } from "zod";

import type { Planner } from "../workflows/research-workflow";
import { askForObject, type Asking } from "./ask-for-object";

const queriesSchema = z.object({ queries: z.array(z.string()) });

// How Mastra's Deep Search planner words its searches
const HOW_TO_SEARCH = [
  "You write web search queries for research. You don't answer the question.",
  "With no gaps given, write three or four short, broad queries that map the topic, one of them naming the current year.",
  "With gaps given, write one query for each gap, aimed at it.",
  "Never repeat a query already searched. Write them as a person would type them.",
].join(" ");

const formatList = (title: string, items: string[]) =>
  items.length ? `\n\n${title}:\n- ${items.join("\n- ")}` : "";

export const createResearchPlanner =
  (asking: Asking): Planner =>
  async (question, gaps, searched) => {
    const { queries } = await askForObject(asking, {
      name: "research-planner",
      instructions: HOW_TO_SEARCH,
      prompt: `Question: ${question}${formatList("Gaps", gaps)}${formatList("Already searched", searched)}`,
      schema: queriesSchema,
    });
    return queries;
  };
