import { formatPercent } from "@/common/utils/format";
import type { Fact, Reply } from "@/features/agent/types/agent-message.types";
import { LedgerError, saleLines } from "@/features/money/ledger";
import type { Context } from "./context";
import {
  AT_CAP_FROM,
  CHIP,
  LABEL,
  LINK,
  NOTE,
  NOTHING_MOVES,
  SHARE_WORDS,
  TEXT,
  TITLE,
} from "./conversation.constants";
import { link, links, note, offer, reply, say } from "./replies";
import { priceOf, type Position, standingOf } from "@/features/money/standing";
import { capOf, usdc } from "./strategy-facts";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// A step the agent asks the person to confirm, with what it would do spelled out, and the button that does it
function propose(
  intro: string,
  title: string,
  rows: Fact[],
  step: NonNullable<Reply["proposal"]>["step"]
): Reply {
  return {
    blocks: [say(`${intro} ${NOTHING_MOVES}`)],
    proposal: { step, title, rows, confirmLabel: title },
  };
}

// Today's price, or what was paid when there is none, so a stock that has dropped out of the feed can still be priced to sell
function pricer({ record, stocks }: Context) {
  const quote = priceOf(stocks);
  const paid = new Map(
    standingOf(record, stocks).positions.map(({ symbol, cost, units }) => [
      symbol,
      cost / units,
    ])
  );
  return (symbol: string) => quote(symbol) ?? paid.get(symbol);
}

export function takeOutCashReply(
  { record, stocks }: Context,
  amount: number | undefined
): Reply {
  const { cash } = standingOf(record, stocks);
  if (!amount) return reply(say(TEXT.proposals.howMuch(usdc(cash))));
  if (amount > cash) {
    return reply(
      note(
        NOTE.notEnoughCash,
        TEXT.proposals.notEnoughCash(usdc(cash)),
        "warning"
      ),
      offer(CHIP.sellHalfOfEverything)
    );
  }
  const rows: Fact[] = [
    { label: LABEL.takeOut, value: usdc(amount) },
    { label: LABEL.cashLeft, value: usdc(cash - amount) },
  ];
  return propose(
    TEXT.proposals.takeOutIntro,
    TITLE.takeOut(usdc(amount)),
    rows,
    { kind: "take-out-cash", amount }
  );
}

const shareWords = (share: number) =>
  SHARE_WORDS[share] ?? formatPercent(share);

export function sellReply(
  context: Context,
  {
    symbols,
    named,
    share,
    isEverything,
  }: {
    symbols: string[];
    named?: string;
    share?: number;
    isEverything: boolean;
  }
): Reply {
  const { record, stocks, now } = context;
  const { positions } = standingOf(record, stocks);
  const heldNames = positions.map(({ symbol }) => symbol);

  if (named) {
    return reply(
      say(TEXT.proposals.notHeld(named, heldNames.join(", "))),
      offer(...heldNames.map(CHIP.sell))
    );
  }
  if (!symbols.length && !isEverything && share !== 1) {
    return reply(
      say(TEXT.proposals.whichStock),
      offer(
        ...heldNames.slice(0, 3).map(CHIP.sellAllOf),
        CHIP.sellHalfOfEverything
      )
    );
  }

  const chosen = symbols.length ? symbols : heldNames;
  const howMuch = share ?? 1;
  try {
    const lines = saleLines(
      record,
      chosen,
      howMuch,
      pricer(context),
      now.toISOString()
    );
    const rows: Fact[] = lines.map(({ symbol, usdc: received }) => ({
      label:
        positions.find(position => position.symbol === symbol)?.name ??
        symbol ??
        "",
      term: TEXT.proposals.sellRow(shareWords(howMuch), symbol ?? ""),
      value: usdc(received),
    }));
    const received = lines.reduce((sum, { usdc: each }) => sum + each, 0);
    const fees = lines.reduce((sum, { fee = 0 }) => sum + fee, 0);
    rows.push(
      { label: LABEL.youReceive, value: usdc(received) },
      { label: LABEL.fees, value: usdc(fees) }
    );

    const what = symbols.length ? chosen.join(", ") : TEXT.proposals.everything;
    const title =
      howMuch === 1 && !symbols.length
        ? TITLE.sellEverything
        : TITLE.sell(shareWords(howMuch), what);
    const step = {
      kind: "sell" as const,
      symbols: symbols.length ? symbols : undefined,
      share: howMuch,
    };
    return propose(TEXT.proposals.sellIntro, title, rows, step);
  } catch (error) {
    if (error instanceof LedgerError)
      return reply(note(NOTE.cantSellThat, error.message, "warning"));
    throw error;
  }
}

// Closing: everything sold at today's prices and the cash taken out, all in one step the person confirms
export function closeReply(context: Context): Reply {
  const { record, stocks, now } = context;
  const { positions, cash } = standingOf(record, stocks);
  try {
    const lines = positions.length
      ? saleLines(
          record,
          positions.map(({ symbol }) => symbol),
          1,
          pricer(context),
          now.toISOString()
        )
      : [];
    const rows: Fact[] = lines.map(({ symbol, usdc: received }) => ({
      label:
        positions.find(position => position.symbol === symbol)?.name ??
        symbol ??
        "",
      term: TEXT.proposals.closeRow(symbol ?? ""),
      value: usdc(received),
    }));
    const fees = lines.reduce((sum, { fee = 0 }) => sum + fee, 0);
    const takenOut =
      cash + lines.reduce((sum, { usdc: received }) => sum + received, 0);
    rows.push(
      { label: LABEL.fees, value: usdc(fees) },
      { label: LABEL.youTakeOut, value: usdc(takenOut) }
    );
    return propose(TEXT.proposals.closeIntro, TITLE.closeStrategy, rows, {
      kind: "close",
    });
  } catch (error) {
    if (error instanceof LedgerError)
      return reply(note(NOTE.cantCloseIt, error.message, "warning"));
    throw error;
  }
}

function ruleCapping({ rules }: Context) {
  return rules.rules.find(
    ({ setting }) => setting?.type === RULE_TYPE.maxWeight
  );
}

// "Put 40% in Tesla", "add more NVIDIA": a stock can't be bought on its own, and the rules cap how much of the strategy one can be
export function moreOfReply(
  context: Context,
  {
    symbol,
    named,
    target,
  }: { symbol?: string; named?: string; target?: number }
): Reply {
  const { record, stocks } = context;
  if (!symbol) {
    const word = named
      ? `${named[0]!.toUpperCase()}${named.slice(1)}`
      : TEXT.proposals.moreOf.thatStock;
    return reply(
      say(TEXT.proposals.moreOf.notInStrategy(word)),
      links(link(LINK.changeRules, "rules", record.id))
    );
  }

  const position: Position | undefined = standingOf(
    record,
    stocks
  ).positions.find(held => held.symbol === symbol);
  const cap = capOf(record);
  const capping = ruleCapping(context);

  if (position && cap && capping && target !== undefined && target > cap) {
    return reply(
      note(
        NOTE.refused(capping.id, capping.label),
        TEXT.proposals.moreOf.refused(formatPercent(target), position.name),
        "negative"
      ),
      links(link(LINK.changeRules, "rules", record.id))
    );
  }

  const now = position
    ? TEXT.proposals.moreOf.weightNow(
        position.name,
        formatPercent(position.weight)
      )
    : "";
  const atCap =
    position && cap && position.weight >= cap * AT_CAP_FROM
      ? TEXT.proposals.moreOf.atCap(formatPercent(cap))
      : "";
  return reply(
    say(`${now}${atCap}${TEXT.proposals.moreOf.cantBuy}`),
    offer(CHIP.whatDoIHold)
  );
}

// The chat's rules never confirm anything: they say where it is done
export function confirmReply({ record, rules }: Context): Reply {
  if (rules.isConfirmed) return reply(say(TEXT.rules.alreadyConfirmed));
  return reply(
    say(TEXT.rules.howToConfirm),
    links(link(LINK.editRules, "rules", record.id))
  );
}

export function lockedReply(
  { record, rules }: Context,
  what: "rules" | "stocks"
): Reply {
  if (!rules.isConfirmed) {
    return reply(
      say(TEXT.rules.notLockedYet(what)),
      links(link(LINK.editRules, "rules", record.id))
    );
  }
  const text =
    what === "rules" ? TEXT.rules.lockedRules : TEXT.rules.lockedStocks;
  return reply(say(text), links(link(LINK.changeRules, "rules", record.id)));
}
