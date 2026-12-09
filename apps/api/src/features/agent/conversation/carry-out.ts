import { changeFunds, sellStocks } from "@/features/strategies/trading/money";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";

import type { ProposedStep, Reply } from "../types/agent-message.types";
import { CHIP, LABEL, TEXT } from "./conversation.constants";
import { note, offer, reply, say } from "./replies";
import { formatUsdc } from "./strategy-facts";

// How much of what a tool answered is shown: enough to read, not a whole report
const RESULT_CHARS = 500;

export type RunTool = (
  tool: string,
  args: Record<string, unknown>
) => Promise<string>;

const toTitle = (tool: string) => {
  const words = tool.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// A tool may answer with data meant for a program, which is no use to read in a chat
const isData = (result: string) => /^\s*[[{]/.test(result);

function buildToolReply(tool: string, result: string): Reply {
  if (tool === "confirm_rules") {
    return reply(say(TEXT.done.backtestStarted), offer(CHIP.howIsItDoing));
  }
  const shown =
    result.length > RESULT_CHARS ? `${result.slice(0, RESULT_CHARS)}…` : result;
  const isReadable = Boolean(shown) && !isData(shown);
  const blocks = [
    say(TEXT.done.tool(toTitle(tool))),
    ...(isReadable ? [note(LABEL.result, shown)] : []),
  ];
  return reply(...blocks, offer(CHIP.howIsItDoing));
}

/// A step the person confirmed, done the way the app's own buttons do it, so the chat and the page can't disagree about
/// what is allowed
export async function executeStep(
  steps: StrategyEngine["steps"],
  ownerId: string,
  strategyId: string,
  step: ProposedStep,
  runTool: RunTool
): Promise<Reply> {
  // Signed in the person's wallet from the card, so there is nothing left to do here but say it is done
  if (step.kind === "wallet-trade") {
    return reply(
      say(TEXT.done.walletTrade),
      offer(CHIP.howIsItDoing, CHIP.whatDoIHold)
    );
  }
  if (step.kind === "tool") {
    const result = await runTool(step.tool, step.args);
    return buildToolReply(step.tool, result);
  }
  if (step.kind === "add-funds") {
    const { cash, bought } = await changeFunds(steps, ownerId, strategyId, {
      direction: "add",
      amount: step.amount,
    });
    return reply(
      say(
        TEXT.done.addedFunds(
          formatUsdc(step.amount),
          TEXT.done.stocks(bought),
          formatUsdc(cash)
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
      say(TEXT.done.tookOut(formatUsdc(step.amount), formatUsdc(cash))),
      offer(CHIP.howIsItDoing)
    );
  }
  if (step.kind === "close") {
    const { takenOut } = await steps.close(ownerId, strategyId);
    return reply(
      say(TEXT.done.closed(formatUsdc(takenOut))),
      offer(CHIP.howDidItDo)
    );
  }
  const { cash, received } = await sellStocks(steps, ownerId, strategyId, {
    symbols: step.symbols,
    share: step.share,
  });
  return reply(
    say(TEXT.done.sold(formatUsdc(received), formatUsdc(cash))),
    offer(CHIP.howIsItDoing, CHIP.whatDoIHold)
  );
}
