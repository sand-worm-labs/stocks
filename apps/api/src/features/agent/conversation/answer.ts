import type { Reply } from "@/features/agent/types/agent-message.types";
import type { Context } from "./context";
import type { Intent } from "./understand";
import { CHIP, LINK, NOTE, TEXT } from "./conversation.constants";
import { MONEY_INTENTS } from "./understand.constants";
import { walletTradeReply } from "./wallet-trade-proposal";
import {
  buildCashReply,
  buildClosedReply,
  buildHelpReply,
  buildHoldingsReply,
  buildResearchReply,
  buildRulesReply,
  buildStandingReply,
} from "./read-answers";
import { link, toLinks, note, offer, reply, say } from "./replies";
import {
  closeReply,
  confirmReply,
  buildLockedReply,
  buildMoreOfReply,
  sellReply,
  takeOutCashReply,
} from "./step-proposals";

// Why money can't be moved yet, for a strategy that is not trading, with where to go next
function buildNotTradingReply({ record }: Context): Reply {
  if (record.status === "unbuildable") {
    return reply(
      say(TEXT.notTrading.unbuildable),
      toLinks(link(LINK.changeIt, "rules", record.id))
    );
  }
  if (record.stage === "rules") {
    return reply(
      say(TEXT.notTrading.atRules),
      toLinks(link(LINK.editRules, "rules", record.id))
    );
  }
  if (record.stage === "researching") {
    const said = record.research?.error
      ? TEXT.notTrading.researchFailed
      : TEXT.notTrading.researching;
    return reply(
      say(said),
      toLinks(link(LINK.watchTheResearch, "portfolio", record.id))
    );
  }
  return reply(
    say(TEXT.notTrading.researched),
    toLinks(
      link(LINK.reviewAndTrade, "portfolio", record.id, "dark"),
      link(LINK.results, "report", record.id)
    )
  );
}

const isTrading = ({ record }: Context) => record.status === "live";

// Deleting is done from the strategy's own page, where the person can see what goes with it. A strategy that holds money is closed first.
function deleteReply({ record }: Context): Reply {
  if (record.status === "live") {
    return reply(say(TEXT.delete.stillTrading), offer(CHIP.closeTheStrategy));
  }
  return reply(say(TEXT.delete.howTo));
}
const isTradingFromWallet = ({ record }: Context) =>
  record.funding?.mode !== "testnet";

// Money moves from the person's wallet, which signs it from a card in the chat: buying more, selling and closing are proposed as such
function buildWalletReply(intent: Intent, context: Context): Reply {
  const isTrading = context.record.status === "live";
  switch (intent.kind) {
    case "add-funds":
      return walletTradeReply(context, {
        action: "buy",
        amount: intent.amount,
      });
    case "sell":
      return isTrading
        ? sellReply(context, intent)
        : walletTradeReply(context, { action: "sell" });
    case "close":
      return isTrading
        ? closeReply(context)
        : walletTradeReply(context, { action: "close" });
    case "rebalance":
      return walletTradeReply(context, { action: "rebalance" });
    default:
      return reply(
        note(NOTE.fromYourWallet, TEXT.walletTrades, "warning"),
        offer(CHIP.howIsItDoing)
      );
  }
}

/// What the agent says to one thing the person asked, from the strategy as it stands. What can be said at any stage is said; a step that moves
/// money is only proposed for a strategy that is trading on testnet, and is only carried out after the person confirms it.
export function answer(intent: Intent, context: Context): Reply {
  switch (intent.kind) {
    case "rules":
      return buildRulesReply(context);
    case "research":
      return buildResearchReply(context);
    case "change-rules":
      return buildLockedReply(context, "rules");
    case "change-stocks":
      return buildLockedReply(context, "stocks");
    case "delete":
      return deleteReply(context);
    case "confirm":
      return confirmReply(context);
    case "help":
    case "unknown":
      return buildHelpReply({
        isTrading: isTrading(context),
        isLocked: context.rules.isConfirmed,
      });
  }

  if (context.record.status === "closed") {
    const isMoney = MONEY_INTENTS.includes(intent.kind);
    return isMoney
      ? reply(say(TEXT.closedNothingToMove))
      : buildClosedReply(context);
  }
  // "Buy it" for a strategy that is ready is the same step as adding funds to one that trades: the wallet signs it from a card
  if (intent.kind === "add-funds" && !isTrading(context))
    return walletTradeReply(context, { action: "buy", amount: intent.amount });
  if (!isTrading(context)) return buildNotTradingReply(context);

  switch (intent.kind) {
    case "standing":
      return buildStandingReply(context);
    case "holdings":
      return buildHoldingsReply(context, intent.symbols);
    case "cash":
      return buildCashReply(context);
  }

  if (isTradingFromWallet(context)) return buildWalletReply(intent, context);

  switch (intent.kind) {
    case "add-funds":
      return reply(
        note(NOTE.cantAddToIt, TEXT.addFromWallet, "warning"),
        offer(CHIP.howIsItDoing)
      );
    case "take-out-cash":
      return takeOutCashReply(context, intent.amount);
    case "sell":
      return sellReply(context, intent);
    case "more-of":
      return buildMoreOfReply(context, intent);
    case "close":
      return closeReply(context);
    case "rebalance":
      return walletTradeReply(context, { action: "rebalance" });
  }
}
