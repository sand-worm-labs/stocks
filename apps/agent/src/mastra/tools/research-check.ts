import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import {
  MAX_CHECKED_CHARS,
  MAX_CHECKED_PAGE_CHARS,
  MAX_RESEARCH_GAPS,
  MAX_RESEARCH_ROUNDS,
} from "../../constants";
import { describeError, logger } from "../../lib/log";
import { readToolAnswer } from "../mcp/tool-answer";
import { type Executable, withExecute } from "./with-execute";

const log = logger("research-check");

// The loop of Mastra's Deep Search template (search, judge what came back, search for what is missing), kept inside our one agent

export type Verdict = { isSufficient: boolean; gaps: string[] };
export type Judge = (question: string, material: string) => Promise<Verdict>;

const SEARCH_FIRST = "Nothing has been searched or read yet. Search first.";
const ENOUGH =
  "What you found answers the question. Write the answer now, from what you read.";
const OUT_OF_ROUNDS =
  "No more searching: write the answer now from what you read, and say plainly what is still missing.";
const UNCHECKED =
  "The research couldn't be checked. Write the answer from what you read, and say what you are unsure of.";

const searchFor = (gaps: string[]) =>
  `Not enough yet. Still missing: ${gaps.join("; ")}. Search for each with new queries, read the best pages, then call this again.`;

/// The same tools, each also keeping what it answered, so the check judges what was really read and not what the agent says it read
export function recordingReads<Tool extends object>(
  tools: Record<string, Tool>,
  reads: string[]
) {
  const entries = Object.entries(tools).map(([key, tool]) => {
    const { execute } = tool as Executable;
    if (!execute) return [key, tool] as const;

    const recorded = async (input: never, context: never) => {
      const answered = await execute(input, context);
      const { text, isError } = readToolAnswer(answered);
      if (!isError) reads.push(`${key} ${JSON.stringify(input)}\n${text}`);
      return answered;
    };
    return [key, withExecute(tool, recorded)] as const;
  });
  return Object.fromEntries(entries);
}

// Every page gets a share of the room, so one long page can't push the rest out
function materialOf(reads: string[]) {
  const share = Math.floor(MAX_CHECKED_CHARS / reads.length);
  const most = Math.min(share, MAX_CHECKED_PAGE_CHARS);
  return reads.map(read => read.slice(0, most)).join("\n\n---\n\n");
}

type CheckInputs = {
  reads: string[];
  judge: Judge;
  // After this there is no time for another round and an answer
  searchUntil: number;
  requestId: string;
};

/// The check one message is given. It counts its own rounds, so a model that keeps finding gaps can't search for ever.
export function researchCheck(inputs: CheckInputs) {
  const { reads, judge, searchUntil, requestId } = inputs;
  let rounds = 0;

  return async (question: string) => {
    if (!reads.length) return SEARCH_FIRST;
    rounds += 1;
    if (Date.now() >= searchUntil) return OUT_OF_ROUNDS;

    try {
      const { isSufficient, gaps } = await judge(question, materialOf(reads));
      log.info("Checked research", {
        requestId,
        round: rounds,
        isSufficient,
        gaps: gaps.length,
      });
      if (isSufficient || !gaps.length) return ENOUGH;
      const missing = gaps.slice(0, MAX_RESEARCH_GAPS);
      if (rounds >= MAX_RESEARCH_ROUNDS)
        return `${OUT_OF_ROUNDS} Missing: ${missing.join("; ")}.`;
      return searchFor(missing);
    } catch (error) {
      log.warn("Research could not be checked", {
        requestId,
        ...describeError(error),
      });
      return UNCHECKED;
    }
  };
}

export function researchCheckTool(inputs: CheckInputs) {
  const check = researchCheck(inputs);
  return createTool({
    id: "check_research",
    description:
      "Judge whether what you have searched and read answers the question. Call it for a research request, after searching and before writing the answer, and again after searching for what it says is missing. Not for an ordinary question.",
    inputSchema: z.object({
      question: z
        .string()
        .describe("What the person wants to know, with what they said matters"),
    }),
    execute: async ({ question }) => check(question),
  });
}
