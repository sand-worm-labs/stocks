import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import {
  MAX_QUERIES,
  MAX_RESEARCH_GAPS,
  MAX_RESEARCH_ROUNDS,
} from "../../constants";
import { describeError, logger } from "../../lib/log";
import { materialOf, pagesOf } from "./research-material";

const log = logger("research");

// Mastra's Deep Search template as fixed steps (plan, search, judge, and again for what is missing), so no model can skip one

export type Verdict = { isSufficient: boolean; gaps: string[] };
export type Judge = (question: string, material: string) => Promise<Verdict>;
export type Planner = (
  question: string,
  gaps: string[],
  searched: string[]
) => Promise<string[]>;
// The pages one search found, best first
export type Search = (query: string) => Promise<string[]>;

export type ResearchSteps = {
  plan: Planner;
  search: Search;
  // A slower search that finds more, run once on the whole question when there is one
  searchDeeply?: Search;
  judge: Judge;
  // After this there is no time for another round and an answer
  searchUntil: number;
  // Aborted when the person stops the answer, or it has gone on too long
  signal: AbortSignal;
  requestId: string;
};

const stateSchema = z.object({
  question: z.string(),
  searched: z.array(z.string()),
  answers: z.array(z.array(z.string())),
  gaps: z.array(z.string()),
  round: z.number(),
  isChecked: z.boolean(),
  isDone: z.boolean(),
  // Why the web couldn't be searched at all
  failure: z.string().optional(),
});

type State = z.infer<typeof stateSchema>;

function note(steps: ResearchSteps, message: string, error: unknown) {
  const { requestId } = steps;
  log.warn(message, { requestId, ...describeError(error) });
}

// A planner that can't be asked still leaves the question, or what is missing, to search for
async function planQueries(steps: ResearchSteps, state: State) {
  const { question, gaps, searched, round } = state;
  const fallback = round === 0 ? [question] : gaps;
  const planned = await steps
    .plan(question, gaps, searched)
    .catch((error: unknown) => {
      note(steps, "Searches could not be planned", error);
      return fallback;
    });
  const isNew = (query: string) =>
    Boolean(query.trim()) && !searched.includes(query);
  const wanted = [...new Set(planned.filter(isNew))];
  const queries = wanted.length ? wanted : fallback.filter(isNew);
  return queries.slice(0, MAX_QUERIES);
}

// One search that fails is left out and the judge says what is then missing. All of them failing is said as it is.
async function searchAll(
  steps: ResearchSteps,
  state: State,
  queries: string[]
) {
  const asked = queries.map(query => steps.search(query));
  if (state.round === 0 && steps.searchDeeply)
    asked.push(steps.searchDeeply(state.question));

  const settled = await Promise.allSettled(asked);
  const failed = settled.filter(each => each.status === "rejected");
  for (const each of failed) note(steps, "A search failed", each.reason);
  const found = settled.flatMap(each =>
    each.status === "fulfilled" ? [each.value] : []
  );
  const isAllFailed = asked.length > 0 && failed.length === asked.length;
  const reason = isAllFailed ? String(failed[0]?.reason) : undefined;
  return { found, reason };
}

async function judgeAnswers(
  steps: ResearchSteps,
  question: string,
  answers: string[][]
) {
  if (!pagesOf(answers).length)
    return { isSufficient: false, gaps: [question], isChecked: true };

  const material = materialOf(answers);
  try {
    const verdict = await steps.judge(question, material);
    return { ...verdict, isChecked: true };
  } catch (error) {
    // Written up as it is, and said to be unchecked
    note(steps, "Research could not be judged", error);
    return { isSufficient: true, gaps: [], isChecked: false };
  }
}

// Plan, search, then judge: the order is fixed here
async function searchRound(steps: ResearchSteps, state: State): Promise<State> {
  if (steps.signal.aborted) return { ...state, isDone: true };

  const queries = await planQueries(steps, state);
  const { found, reason } = await searchAll(steps, state, queries);
  const searched = [...state.searched, ...queries];
  const answers = [...state.answers, ...found];
  const round = state.round + 1;
  const after = { ...state, searched, answers, round };
  if (reason && !pagesOf(answers).length)
    return { ...after, failure: reason, isDone: true };

  const verdict = await judgeAnswers(steps, state.question, answers);
  const { isSufficient, isChecked } = verdict;
  const gaps = isSufficient ? [] : verdict.gaps.slice(0, MAX_RESEARCH_GAPS);
  log.info("Searched a round", {
    requestId: steps.requestId,
    round,
    pages: pagesOf(answers).length,
    gaps: gaps.length,
  });
  return { ...after, gaps, isChecked, isDone: !gaps.length };
}

/// Searches until what was found answers the question, the rounds are used up, time is short or the person stops it
export async function runResearch(steps: ResearchSteps, question: string) {
  const round = createStep({
    id: "search-round",
    inputSchema: stateSchema,
    outputSchema: stateSchema,
    execute: ({ inputData }) => searchRound(steps, inputData),
  });
  const isOver = async ({ inputData }: { inputData: State }) =>
    inputData.isDone ||
    inputData.round >= MAX_RESEARCH_ROUNDS ||
    steps.signal.aborted ||
    Date.now() >= steps.searchUntil;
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
      searched: [],
      answers: [],
      gaps: [],
      round: 0,
      isChecked: true,
      isDone: false,
    },
  });
  steps.signal.throwIfAborted();
  if (finished.status !== "success") throw new Error("The research stopped");

  const { answers, gaps, isChecked, failure } = finished.result;
  return { answers, gaps, isChecked, failure };
}
