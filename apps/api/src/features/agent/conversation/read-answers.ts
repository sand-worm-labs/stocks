import { formatPercent } from "@/common/utils/format";
import type { Fact, Reply } from "@/features/agent/types/agent-message.types";
import { link, toLinks, note, offer, reply, say } from "./replies";
import {
  type Position,
  type Standing,
  computeStanding,
} from "@/features/money/standing";
import { LEDGER_KIND } from "@/features/money/trade.constants";
import { describeMovement, formatUsdc } from "./strategy-facts";
import type { Context } from "./context";
import { CHIP, LABEL, LINK, NOTE, TEXT } from "./conversation.constants";
import { RULE_STATE } from "@/features/strategies/rules/rules.constants";

const describeWeight = (position: Position) =>
  TEXT.holdings.weight(formatPercent(position.weight));

function positionFact(position: Position): Fact {
  return {
    label: position.name,
    term: `${position.symbol} · ${describeWeight(position)}`,
    value: `${formatUsdc(position.value)} (${formatPercent(position.change, { signed: true })})`,
  };
}

function buildHoldingsBlock({ positions, cash }: Standing) {
  const rows = positions.map(positionFact);
  if (cash > 0) rows.push({ label: LABEL.cash, value: formatUsdc(cash) });
  return { type: "facts" as const, title: LABEL.whatItHolds, rows };
}

const describeChange = (standing: Standing) =>
  describeMovement(standing.change) === "level"
    ? TEXT.standing.level(formatUsdc(standing.invested))
    : TEXT.standing.moved(
        describeMovement(standing.change),
        formatUsdc(standing.invested)
      );

type RuleStanding = Context["rules"]["rules"][number]["standing"];

// A rule is over its line when it says so, or when it is further than all the way to its limit: the same reading the rules page draws
const isOver = (standing: RuleStanding) =>
  Boolean(standing?.isBroken) || (standing?.closeness ?? 0) > 1;

export function buildStandingReply({ record, stocks, rules }: Context): Reply {
  const standing = computeStanding(record, stocks);
  const text = TEXT.standing.summary(
    record.name,
    formatUsdc(standing.value),
    describeChange(standing)
  );
  const over = rules.rules.filter(rule => isOver(rule.standing));
  const warnings = over.map(({ id, label, standing: reading }) =>
    note(
      NOTE.overItsLimit,
      TEXT.standing.overItsLimit(id, label, reading?.reading),
      "warning"
    )
  );
  return reply(say(text), buildHoldingsBlock(standing), ...warnings);
}

// What a closed strategy came to: what was put in and what was taken out, fees counted
export function buildClosedReply({ record }: Context): Reply {
  const lines = record.ledger ?? [];
  const putIn = lines
    .filter(({ kind }) => kind === LEDGER_KIND.deposit)
    .reduce((sum, { usdc: amount }) => sum + amount, 0);
  const takenOut = lines
    .filter(({ kind }) => kind === LEDGER_KIND.withdraw)
    .reduce((sum, { usdc: amount }) => sum - amount, 0);
  const when = record.closedAt
    ? TEXT.closedOn(
        new Date(record.closedAt).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        })
      )
    : "";
  const result =
    putIn > 0 ? TEXT.closedResult(describeMovement(takenOut / putIn - 1)) : "";
  return reply(
    say(
      TEXT.closed(
        record.name,
        when,
        formatUsdc(putIn),
        formatUsdc(takenOut),
        result
      )
    ),
    toLinks(
      link(LINK.openTheResults, "report", record.id),
      link(LINK.activity, "activity", record.id)
    )
  );
}

export function buildHoldingsReply(
  { record, stocks }: Context,
  symbols: string[]
): Reply {
  const standing = computeStanding(record, stocks);
  const named = standing.positions.filter(({ symbol }) =>
    symbols.includes(symbol)
  );
  if (!named.length)
    return reply(say(TEXT.holdings.all), buildHoldingsBlock(standing));

  const lines = named.map(position =>
    TEXT.holdings.named(
      position.name,
      describeWeight(position),
      formatUsdc(position.value),
      describeMovement(position.change)
    )
  );
  return reply(
    say(lines.join(" ")),
    offer(CHIP.howIsItDoing, CHIP.whatAreMyRules)
  );
}

export function buildCashReply({ record, stocks }: Context): Reply {
  const { cash } = computeStanding(record, stocks);
  if (cash > 0)
    return reply(
      say(TEXT.cash.some(formatUsdc(cash))),
      offer(CHIP.takeOutCash)
    );
  return reply(say(TEXT.cash.none), offer(CHIP.whatDoIHold));
}

// What the idea named that can't be bought, said wherever the rules or the research are talked about, so it is never found out from the results
function listCoverageNotes(
  { coverage }: Context,
  { isConfirmed }: { isConfirmed: boolean }
) {
  if (!coverage.headline) return [];
  const isMissing = coverage.couldntMatch.length > 0;
  const text =
    isConfirmed && isMissing
      ? TEXT.coverage.notTested(
          coverage.headline,
          coverage.tests.map(({ symbol }) => symbol).join(", ")
        )
      : coverage.detail;
  return [
    note(coverage.headline, text ?? "", isMissing ? "warning" : undefined),
  ];
}

export function buildRulesReply(context: Context): Reply {
  const { rules } = context;
  // Until they are confirmed the rules are on the page beside the chat, in the diagram, so they are not listed here again
  if (!rules.isConfirmed) {
    const where = rules.rules.length ? TEXT.rules.inDiagram : TEXT.rules.none;
    return reply(say(where), ...listCoverageNotes(context, rules));
  }

  const block = {
    type: "rules" as const,
    title: LABEL.yourRules,
    note: LABEL.locked,
    rules: rules.rules.map(({ id, label, standing }) => ({
      id,
      label,
      state: isOver(standing) ? RULE_STATE.broken : RULE_STATE.holds,
      detail: standing?.reading,
    })),
  };
  return reply(
    say(TEXT.rules.locked),
    ...listCoverageNotes(context, rules),
    block
  );
}

export function buildResearchReply(context: Context): Reply {
  const { record } = context;
  const result = record.research?.result;
  if (!result) return reply(say(TEXT.research.none));

  const worries = result.checks
    .filter(({ tone }) => tone !== "good")
    .slice(0, 2);
  const notes = worries.map(({ tone, text }) =>
    note(NOTE.worthKnowing, text, tone === "bad" ? "negative" : "warning")
  );
  return reply(
    say(result.headline),
    ...listCoverageNotes(context, { isConfirmed: true }).slice(0, 1),
    ...notes,
    toLinks(link(LINK.openTheResults, "report", record.id))
  );
}

export function buildHelpReply({
  isTrading,
  isLocked,
}: {
  isTrading: boolean;
  isLocked: boolean;
}): Reply {
  const trading = isTrading ? TEXT.help.whenTrading : "";
  const limits = isLocked ? TEXT.help.cannot : TEXT.help.notLocked;
  return reply(
    say(`${TEXT.help.intro}${trading}${limits}`),
    offer(
      CHIP.howIsItDoing,
      CHIP.whatAreMyRules,
      ...(isTrading ? [CHIP.whatDoIHold] : [])
    )
  );
}
