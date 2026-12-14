import { formatPercent } from "@/common/utils/format";
import { planRebalance } from "@/features/strategies/trading/rebalance";
import { hasMethod } from "@/features/playbook/shares";
import {
  describeMethodRule,
  isMethodRule,
} from "@/features/strategies/rules/method-rules";
import { MIN_BUY_AMOUNT } from "@/features/strategies/trading/trade.constants";

import type { Fact, Reply, WalletTrade } from "../types/agent-message.types";
import type { Context } from "./context";
import { LABEL, SHARE_WORDS, TEXT, TITLE } from "./conversation.constants";
import { note, reply, say } from "./replies";
import { formatUsdc } from "./strategy-facts";

const WALLET = TEXT.proposals.wallet;

const shareWords = (share: number) =>
  SHARE_WORDS[share] ?? formatPercent(share);

const walletRow = (): Fact => ({
  label: WALLET.walletRow,
  value: WALLET.walletValue,
});

function toCard(trade: WalletTrade, title: string, rows: Fact[]): Reply {
  return {
    blocks: [say(WALLET.intro)],
    proposal: {
      step: { kind: "wallet-trade", trade },
      title,
      rows: [...rows, walletRow()],
      confirmLabel: title,
    },
  };
}

// What is planned to be bought, which is also the most a strategy that isn't trading yet may put in: its budget
function plannedOf({ record }: Context) {
  const orders = record.orders ?? [];
  const spend = orders.reduce((sum, order) => sum + order.spend, 0);
  return { symbols: orders.map(order => order.symbol), spend };
}

function buyCard(context: Context, trade: WalletTrade): Reply {
  const { record } = context;
  const isTrading = record.status === "live";
  const planned = plannedOf(context);

  if (!isTrading && (record.stage !== "ready" || !planned.spend))
    return reply(note(LABEL.strategy, WALLET.notReady, "warning"));

  const amount = trade.amount ?? (isTrading ? undefined : planned.spend);
  if (amount === undefined) return reply(say(WALLET.howMuch));
  if (amount < MIN_BUY_AMOUNT)
    return reply(
      say(`The least you can buy is ${formatUsdc(MIN_BUY_AMOUNT)}.`)
    );
  if (!isTrading && amount > planned.spend + 0.005)
    return reply(
      note(
        LABEL.strategy,
        WALLET.overBudget(formatUsdc(planned.spend)),
        "warning"
      )
    );

  const symbols = trade.symbols?.length
    ? trade.symbols
    : isTrading
      ? record.holdings.map(({ symbol }) => symbol)
      : planned.symbols;
  const rows: Fact[] = [
    { label: WALLET.buyRow, value: formatUsdc(amount) },
    { label: WALLET.acrossRow, value: symbols.join(", ") },
  ];
  const title = isTrading
    ? TITLE.addFunds(formatUsdc(amount))
    : TITLE.buy(formatUsdc(amount));
  return toCard({ ...trade, amount }, title, rows);
}

function sellCard({ record }: Context, trade: WalletTrade): Reply {
  const held = record.holdings.map(({ symbol }) => symbol);
  if (!held.length) return reply(say(WALLET.nothingHeld));
  const named = trade.symbols?.filter(symbol => !held.includes(symbol)) ?? [];
  if (named.length)
    return reply(
      say(TEXT.proposals.notHeld(named.join(", "), held.join(", ")))
    );

  const share = trade.share ?? 1;
  const chosen = trade.symbols?.length ? trade.symbols : held;
  const words = shareWords(share);
  const rows: Fact[] = [
    { label: WALLET.sellRow, value: `${words} of ${chosen.join(", ")}` },
  ];
  const what = trade.symbols?.length
    ? chosen.join(", ")
    : TEXT.proposals.everything;
  const title =
    share === 1 && !trade.symbols?.length
      ? TITLE.sellEverything
      : TITLE.sell(words, what);
  return toCard({ action: "sell", symbols: trade.symbols, share }, title, rows);
}

const symbolsOf = (names: string[]) => names.join(", ");

const rebalanceProposal = (rows: Fact[]): Reply => ({
  blocks: [say(WALLET.rebalanceIntro)],
  proposal: {
    step: { kind: "wallet-trade", trade: { action: "rebalance" } },
    title: TITLE.rebalance,
    rows: [...rows, walletRow()],
    confirmLabel: TITLE.rebalance,
  },
});

// What putting it back would do, from today's prices: what is sold, what is bought with it, and which rule or band made it needed
function rebalanceCard({ record, stocks }: Context): Reply {
  // Rules that split or rank read past prices, which aren't here: the trades are worked out when the person confirms
  if (hasMethod(record.rules)) {
    const rules = record.rules.filter(isMethodRule).map(describeMethodRule);
    return rebalanceProposal([
      { label: WALLET.rulesRow, value: rules.join(". ") },
    ]);
  }
  const price = (symbol: string) =>
    stocks.find(stock => stock.symbol === symbol)?.price;
  const plan = planRebalance(record, price);
  if (!plan.isNeeded) return reply(say(WALLET.nothingToPutBack));

  const names = (side: "buy" | "sell") =>
    plan.trades
      .filter(trade => trade.side === side)
      .map(({ symbol }) => symbol);
  const worth = (side: "buy" | "sell") =>
    plan.trades
      .filter(trade => trade.side === side)
      .reduce((sum, { value }) => sum + value, 0);
  const over = plan.positions.filter(({ isOverCap }) => isOverCap);
  const drifted = plan.positions.filter(
    ({ isOutOfBand, isOverCap }) => isOutOfBand && !isOverCap
  );
  const rows: Fact[] = [
    ...(over.length
      ? [
          {
            label: WALLET.overCapRow,
            value: symbolsOf(over.map(({ symbol }) => symbol)),
          },
        ]
      : []),
    ...(drifted.length
      ? [
          {
            label: WALLET.outOfBandRow,
            value: symbolsOf(drifted.map(({ symbol }) => symbol)),
          },
        ]
      : []),
    ...(names("sell").length
      ? [
          {
            label: WALLET.sellsRow,
            term: symbolsOf(names("sell")),
            value: formatUsdc(worth("sell")),
          },
        ]
      : []),
    ...(names("buy").length
      ? [
          {
            label: WALLET.buysRow,
            term: symbolsOf(names("buy")),
            value: formatUsdc(worth("buy")),
          },
        ]
      : []),
    { label: WALLET.feesRow, value: formatUsdc(plan.fees) },
  ];
  return rebalanceProposal(rows);
}

function closeCard(): Reply {
  return toCard({ action: "close" }, TITLE.closeStrategy, [
    { label: WALLET.sellRow, value: WALLET.closeRow },
  ]);
}

/// A trade for the person's own wallet to sign, spelled out as a card. What is checked here is what can be known without the wallet: that the
/// strategy is in a state to be traded this way, and that what was asked is in what it holds or plans. The prices, the fees and what the wallet
/// has are worked out when the person confirms, as they are for the page's own buttons.
export function walletTradeReply(context: Context, trade: WalletTrade): Reply {
  const { record } = context;
  if (record.status === "closed") return reply(say(WALLET.closed));
  if (record.status === "live" && record.funding?.mode !== "live")
    return reply(note(LABEL.strategy, WALLET.simulated, "warning"));

  if (trade.action === "buy") return buyCard(context, trade);
  if (record.status !== "live") return reply(say(WALLET.notTrading));
  if (trade.action === "rebalance") return rebalanceCard(context);
  return trade.action === "sell" ? sellCard(context, trade) : closeCard();
}
