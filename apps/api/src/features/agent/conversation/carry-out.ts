import { changeFunds, sellStocks } from "@/features/strategies/trading/money";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";

import type { ProposedStep, Reply } from "../types/agent-message.types";
import { CHIP, LABEL, TEXT } from "./conversation.constants";
import { note, offer, reply, say } from "./replies";
import { usdc } from "./strategy-facts";

// How much of what a tool answered is shown: enough to read, not a whole report
const RESULT_CHARS = 500;

export type RunTool = (
  tool: string,
  args: Record<string, unknown>
) => Promise<string>;

const titleOf = (tool: string) => {
  const words = tool.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/// A step the person confirmed, done the way the app's own buttons do it, so the chat and the page can't disagree about
/// what is allowed
export async function carryOut(
  steps: StrategyEngine["steps"],
  ownerId: string,
  strategyId: string,
  step: ProposedStep,
  runTool: RunTool
): Promise<Reply> {
  if (step.kind === "tool") {
    const result = await runTool(step.tool, step.args);
    const shown =
      result.length > RESULT_CHARS
        ? `${result.slice(0, RESULT_CHARS)}…`
        : result;
    const blocks = [
      say(TEXT.done.tool(titleOf(step.tool))),
      ...(shown ? [note(LABEL.result, shown)] : []),
    ];
    return reply(...blocks, offer(CHIP.howIsItDoing));
  }
  if (step.kind === "add-funds") {
    const { cash, bought } = await changeFunds(steps, ownerId, strategyId, {
      direction: "add",
      amount: step.amount,
    });
    return reply(
      say(
        TEXT.done.addedFunds(
          usdc(step.amount),
          TEXT.done.stocks(bought),
          usdc(cash)
        )
      ),
      offer(CHIP.howIsItDoing, CHIP.whatDoIHold)
    );
  }
  if (step.kind === "take-out-cash") {
    const { cash } = await changeFunds(steps, ownerId, strategyId, {
      direction: "remove",
      amount: step.amount,
    });
    return reply(
      say(TEXT.done.tookOut(usdc(step.amount), usdc(cash))),
      offer(CHIP.howIsItDoing)
    );
  }
  if (step.kind === "close") {
    const { takenOut } = await steps.close(ownerId, strategyId);
    return reply(say(TEXT.done.closed(usdc(takenOut))), offer(CHIP.howDidItDo));
  }
  const { cash, received } = await sellStocks(steps, ownerId, strategyId, {
    symbols: step.symbols,
    share: step.share,
  });
  return reply(
    say(TEXT.done.sold(usdc(received), usdc(cash))),
    offer(CHIP.howIsItDoing, CHIP.whatDoIHold)
  );
}
