import { isSaidIn } from "@/features/strategies/brief/said-numbers";
import { buildQuestions } from "@/features/agent/questions/build-questions";
import type { Question } from "@/features/agent/types/question.types";
import { readTolerance } from "@/features/strategies/brief/parse";
import { assembleDesign } from "@/features/strategies/design/assemble";
import { draftFromIdea } from "@/features/strategies/design/draft-from-idea";
import type {
  Design,
  Market,
} from "@/features/strategies/design/pipeline.types";

import type { ToolStep } from "@/features/agent/types/agent-message.types";

import { toToolStep } from "./design-activity";
import { FALLBACK_REASON } from "./design.constants";
import {
  applyStep,
  asTheIdeaSays,
  isDraftChange,
  emptyDraft,
  fillFromFallback,
  stepFromAgent,
  type PartialDraft,
} from "./design-steps";
import type { DesignStep, Fallback } from "./types/design-step.types";

export type DesignReply = {
  said: string;
  steps: ToolStep[];
  questions?: Question[];
};

// What a design is made with. Each is a function, so the design can be made without a model or a database (test/features/design).
export type DesignDeps = {
  brief: string;
  // The AI's raw steps, or nothing when it can't be asked, with why for the person
  agentSteps?: () => AsyncIterable<unknown>;
  whyNoAgent?: Fallback;
  market: () => Promise<Market>;
  // Keeps the finished design as the strategy's rules to confirm
  finish: (design: Design) => Promise<void>;
  // Keeps the design in the strategy's chat: what the AI said, and each thing it did, so they stay once the page shows the rules
  keepReply: (reply: DesignReply) => Promise<void>;
  // Whether the person stopped the AI, which ends its part early
  isStopped?: () => boolean;
  // Says why the AI's part ended early, for the log
  warn: (message: string) => void;
};

// The AI's steps, each passed on as it is taken, with the draft they make. A failure part way through keeps what came before it.
async function fromAgent(
  deps: DesignDeps,
  publish: (step: DesignStep) => void
): Promise<{ draft: PartialDraft; fallback?: Fallback; why?: string }> {
  let draft = emptyDraft();
  if (!deps.agentSteps)
    return { draft, fallback: deps.whyNoAgent ?? FALLBACK_REASON.notSetUp };

  try {
    for await (const raw of deps.agentSteps()) {
      const read = stepFromAgent(raw);
      if (!read || read.type === "done") continue;
      const step = asTheIdeaSays(read, deps.brief);
      if (step.type === "error")
        return { draft, fallback: FALLBACK_REASON.failed, why: step.message };
      // A number the idea never gave is not the person's rule, so it is not set and they are asked instead
      const isInvented =
        step.type === "rule" && !isSaidIn(step.rule, deps.brief);
      if (isInvented || !isDraftChange(draft, step)) continue;
      draft = applyStep(draft, step);
      publish(step);
    }
    return { draft };
  } catch (error) {
    if (deps.isStopped?.()) return { draft, fallback: FALLBACK_REASON.stopped };
    return {
      draft,
      fallback: FALLBACK_REASON.failed,
      why: error instanceof Error ? error.message : String(error),
    };
  }
}

// Whether the AI left something only the idea's own words can fill in. No rules is not that: an idea may state none.
const isIncomplete = (draft: PartialDraft) => !draft.name || !draft.include;

/// Designs a strategy in front of the person, publishing each step as it is made, and keeps the result. The AI writes what it can; whatever
/// it leaves out, or everything when it can't be asked, is read from the idea by fixed rules and told the same way. Ends with `done`.
export async function produceDesign(
  deps: DesignDeps,
  publishStep: (step: DesignStep) => void
) {
  const activity: ToolStep[] = [];
  const publish = (step: DesignStep) => {
    const line = toToolStep(step);
    if (line) activity.push(line);
    publishStep(step);
  };

  const fromAi = await fromAgent(deps, publish);
  if (fromAi.why) deps.warn(fromAi.why);

  const fallback = draftFromIdea(deps.brief);
  const tolerance = readTolerance(deps.brief);
  const { missing, draft } = fillFromFallback(
    fromAi.draft,
    fallback,
    tolerance
  );
  // The person is told the AI didn't write it all only when part of what they see came from the fixed rules
  if (missing.length && (fromAi.fallback || isIncomplete(fromAi.draft))) {
    publish({
      type: "fallback",
      ...(fromAi.fallback ?? FALLBACK_REASON.failed),
    });
  }
  missing.forEach(publish);

  const market = await deps.market();
  const design = assembleDesign(deps.brief, draft, market);
  await deps.finish(design);
  const questions = buildQuestions(design, market);
  await deps.keepReply({
    said: fromAi.draft.said.trim(),
    steps: activity,
    questions,
  });
  publish({ type: "done" });
}
