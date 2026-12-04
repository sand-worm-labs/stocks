import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import {
  MAX_CHECKED_CHARS,
  MAX_CHECKED_PAGE_CHARS,
  MAX_QUERIES,
  MAX_RESEARCH_GAPS,
  MAX_RESEARCH_ROUNDS,
} from "../../constants";
import { describeError, logger } from "../../lib/log";

const log = logger("research");

// Mastra's Deep Search template as fixed steps (plan, search, judge, and again for what is missing), so no model can skip one

export type Verdict = { isSufficient: boolean; gaps: string[] };
export type Judge = (question: string, material: string) => Promise<Verdict>;
export type Planner = (
  question: string,
  gaps: string[],
  searched: string[]
) => Promise<string[]>;
export type Search = (query: string) => Promise<string>;

export type ResearchSteps = {
  plan: Planner;
  search: Search;
  // A slower search that finds more, run once on the whole question when there is one
  searchDeeply?: Search;
  judge: Judge;
  // After this there is no time for another round and an answer
  searchUntil: number;
  requestId: string;
};

const stateSchema = z.object({
  question: z.string(),
  queries: z.array(z.string()),
  searched: z.array(z.string()),
  pages: z.array(z.string()),
  gaps: z.array(z.string()),
  round: z.number(),
  isDone: z.boolean(),
});

type State = z.infer<typeof stateSchema>;

// Every search gets a share of the room, so one long answer can't push the rest out
export function materialOf(pages: string[]) {
  const share = Math.floor(MAX_CHECKED_CHARS / Math.max(pages.length, 1));
  const most = Math.min(share, MAX_CHECKED_PAGE_CHARS);
  return pages.map(page => page.slice(0, most)).join("\n\n---\n\n");
}

// A planner that can't be asked still leaves the question itself to search for
async function queriesFor(steps: ResearchSteps, state: State) {
  const { question, gaps, searched, round } = state;
  const fallback = round === 0 ? [question] : gaps;
  const planned = await steps
    .plan(question, gaps, searched)
    .catch((error: unknown) => {
      log.warn("Searches could not be planned", {
        requestId: steps.requestId,
        ...describeError(error),
      });
      return fallback;
    });
  const fresh = planned.filter(query => !searched.includes(query));
  return fresh.slice(0, MAX_QUERIES);
}

// One search that fails is left out: the judge says what is then missing
async function searchAll(steps: ResearchSteps, state: State) {
  const { question, queries, round } = state;
  const asked = queries.map(query => steps.search(query));
  if (round === 0 && steps.searchDeeply)
    asked.push(steps.searchDeeply(question));

  const answered = await Promise.allSettled(asked);
  return answered.flatMap(each =>
    each.status === "fulfilled" ? [each.value] : []
  );
}

async function verdictOn(steps: ResearchSteps, state: State) {
  const { question, pages } = state;
  if (!pages.length) return { isSufficient: false, gaps: [question] };

  const material = materialOf(pages);
  // Research that can't be judged is written up as it is
  return steps.judge(question, material).catch((error: unknown) => {
    log.warn("Research could not be judged", {
      requestId: steps.requestId,
      ...describeError(error),
    });
    return { isSufficient: true, gaps: [] };
  });
}

// Plan, search, then judge: the order is fixed here
async function searchRound(steps: ResearchSteps, state: State) {
  const queries = await queriesFor(steps, state);
  const found = await searchAll(steps, { ...state, queries });
  const searched = [...state.searched, ...queries];
  const pages = [...state.pages, ...found];

  const { isSufficient, gaps } = await verdictOn(steps, { ...state, pages });
  const round = state.round + 1;
  const missing = isSufficient ? [] : gaps.slice(0, MAX_RESEARCH_GAPS);
  log.info("Searched a round", {
    requestId: steps.requestId,
    round,
    pages: pages.length,
    gaps: missing.length,
  });
  const isDone = !missing.length;
  return {
    ...state,
    queries,
    searched,
    pages,
    gaps: missing,
    round,
    isDone,
  };
}

/// Searches until what was found answers the question, the rounds are used up or time is short
export async function runResearch(steps: ResearchSteps, question: string) {
  const isOver = async ({ inputData }: { inputData: State }) =>
    inputData.isDone ||
    inputData.round >= MAX_RESEARCH_ROUNDS ||
    Date.now() >= steps.searchUntil;
  const round = createStep({
    id: "search-round",
    inputSchema: stateSchema,
    outputSchema: stateSchema,
    execute: ({ inputData }) => searchRound(steps, inputData),
  });
  const workflow = createWorkflow({
    id: "research",
    inputSchema: stateSchema,
    outputSchema: stateSchema,
  })
    .dountil(round, isOver)
    .commit();

  const run = await workflow.createRun();
  const finished = await run.start({
    inputData: {
      question,
      queries: [],
      searched: [],
      pages: [],
      gaps: [],
      round: 0,
      isDone: false,
    },
  });
  if (finished.status !== "success") throw new Error("The research stopped");

  const { pages, gaps } = finished.result;
  return { pages, gaps };
}
