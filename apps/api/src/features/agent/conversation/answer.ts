import type { Reply } from "@/features/agent/types/agent-message.types";
import type { Context } from "./context";
import type { Intent } from "./understand";
import { CHIP, LINK, NOTE, TEXT } from "./conversation.constants";
import { MONEY_INTENTS } from "./understand.constants";
import {
  cashReply,
  closedReply,
  helpReply,
  holdingsReply,
  researchReply,
  rulesReply,
  standingReply,
} from "./read-answers";
import { link, links, note, offer, reply, say } from "./replies";
import {
  closeReply,
  confirmReply,
  lockedReply,
  moreOfReply,
  sellReply,
  takeOutCashReply,
} from "./step-proposals";

// Why money can't be moved yet, for a strategy that is not trading, with where to go next
function notTradingReply({ record }: Context): Reply {
  if (record.status === "unbuildable") {
    return reply(
      say(TEXT.notTrading.unbuildable),
      links(link(LINK.changeIt, "rules", record.id))
    );
  }
  if (record.stage === "rules") {
    return reply(
      say(TEXT.notTrading.atRules),
      links(link(LINK.editRules, "rules", record.id))
    );
  }
  if (record.stage === "researching") {
    const said = record.research?.error
      ? TEXT.notTrading.researchFailed
      : TEXT.notTrading.researching;
    return reply(
      say(said),
      links(link(LINK.watchTheResearch, "portfolio", record.id))
    );
  }
  return reply(
    say(TEXT.notTrading.researched),
    links(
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
const tradesFromWallet = ({ record }: Context) =>
  record.funding?.mode !== "testnet";

/// What the agent says to one thing the person asked, from the strategy as it stands. What can be said at any stage is said; a step that moves
/// money is only proposed for a strategy that is trading on testnet, and is only carried out after the person confirms it.
export function answer(intent: Intent, context: Context): Reply {
  switch (intent.kind) {
    case "rules":
      return rulesReply(context);
    case "research":
      return researchReply(context);
    case "change-rules":
      return lockedReply(context, "rules");
    case "change-stocks":
      return lockedReply(context, "stocks");
    case "delete":
      return deleteReply(context);
    case "confirm":
      return confirmReply(context);
    case "help":
    case "unknown":
      return helpReply({
        isTrading: isTrading(context),
        isLocked: context.rules.isConfirmed,
      });
  }

  if (context.record.status === "closed") {
    const isMoney = MONEY_INTENTS.includes(intent.kind);
    return isMoney
      ? reply(say(TEXT.closedNothingToMove))
      : closedReply(context);
  }
  if (!isTrading(context)) return notTradingReply(context);

  switch (intent.kind) {
    case "standing":
      return standingReply(context);
    case "holdings":
      return holdingsReply(context, intent.symbols);
    case "cash":
      return cashReply(context);
  }

  if (tradesFromWallet(context))
    return reply(
      note(NOTE.fromYourWallet, TEXT.walletTrades, "warning"),
      offer(CHIP.howIsItDoing)
    );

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
      return moreOfReply(context, intent);
    case "close":
      return closeReply(context);
  }
}
