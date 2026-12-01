import { formatPercent } from '@/common/utils/format';
import type { Fact, Reply } from '@/features/agent/types/agent-message.types';
import { link, links, note, offer, reply, say } from './replies';
import { type Position, type Standing, standingOf } from '@/features/money/standing';
import { movement, usdc } from './strategy-facts';
import type { Context } from './context';
import { CHIP, LABEL, LINK, NOTE, TEXT } from './conversation.constants';

const weightOf = (position: Position) => TEXT.holdings.weight(formatPercent(position.weight));

function positionFact(position: Position): Fact {
  return {
    label: position.name,
    term: `${position.symbol} · ${weightOf(position)}`,
    value: `${usdc(position.value)} (${formatPercent(position.change, { signed: true })})`,
  };
}

function holdingsBlock({ positions, cash }: Standing) {
  const rows = positions.map(positionFact);
  if (cash > 0) rows.push({ label: LABEL.cash, value: usdc(cash) });
  return { type: 'facts' as const, title: LABEL.whatItHolds, rows };
}

const against = (standing: Standing) =>
  movement(standing.change) === 'level'
    ? TEXT.standing.level(usdc(standing.invested))
    : TEXT.standing.moved(movement(standing.change), usdc(standing.invested));

type RuleStanding = Context['rules']['rules'][number]['standing'];

// A rule is over its line when it says so, or when it is further than all the way to its limit: the same reading the rules page draws
const isOver = (standing: RuleStanding) => Boolean(standing?.isBroken) || (standing?.closeness ?? 0) > 1;

export function standingReply({ record, stocks, rules }: Context): Reply {
  const standing = standingOf(record, stocks);
  const text = TEXT.standing.summary(record.name, usdc(standing.value), against(standing));
  const over = rules.rules.filter((rule) => isOver(rule.standing));
  const warnings = over.map(({ id, label, standing: reading }) => note(NOTE.overItsLimit, TEXT.standing.overItsLimit(id, label, reading?.reading), 'warning'));
  return reply(say(text), holdingsBlock(standing), ...warnings);
}

// What a closed strategy came to: what was put in and what was taken out, fees counted
export function closedReply({ record }: Context): Reply {
  const lines = record.ledger ?? [];
  const putIn = lines.filter(({ kind }) => kind === 'deposit').reduce((sum, { usdc: amount }) => sum + amount, 0);
  const takenOut = lines.filter(({ kind }) => kind === 'withdraw').reduce((sum, { usdc: amount }) => sum - amount, 0);
  const when = record.closedAt ? TEXT.closedOn(new Date(record.closedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })) : '';
  const result = putIn > 0 ? TEXT.closedResult(movement(takenOut / putIn - 1)) : '';
  return reply(
    say(TEXT.closed(record.name, when, usdc(putIn), usdc(takenOut), result)),
    links(link(LINK.openTheResults, 'report', record.id), link(LINK.activity, 'activity', record.id)),
  );
}

export function holdingsReply({ record, stocks }: Context, symbols: string[]): Reply {
  const standing = standingOf(record, stocks);
  const named = standing.positions.filter(({ symbol }) => symbols.includes(symbol));
  if (!named.length) return reply(say(TEXT.holdings.all), holdingsBlock(standing));

  const lines = named.map((position) => TEXT.holdings.named(position.name, weightOf(position), usdc(position.value), movement(position.change)));
  return reply(say(lines.join(' ')), offer(CHIP.howIsItDoing, CHIP.whatAreMyRules));
}

export function cashReply({ record, stocks }: Context): Reply {
  const { cash } = standingOf(record, stocks);
  if (cash > 0) return reply(say(TEXT.cash.some(usdc(cash))), offer(CHIP.takeOutCash));
  return reply(say(TEXT.cash.none), offer(CHIP.whatDoIHold));
}

// What the idea named that can't be bought, said wherever the rules or the research are talked about, so it is never found out from the results
function coverageNotes({ coverage }: Context, { isConfirmed }: { isConfirmed: boolean }) {
  if (!coverage.headline) return [];
  const isMissing = coverage.couldntMatch.length > 0;
  const text = isConfirmed && isMissing ? TEXT.coverage.notTested(coverage.headline, coverage.tests.map(({ symbol }) => symbol).join(', ')) : coverage.detail;
  return [note(coverage.headline, text ?? '', isMissing ? 'warning' : undefined)];
}

export function rulesReply(context: Context): Reply {
  const { record, rules } = context;
  const intro = rules.isConfirmed ? TEXT.rules.locked : TEXT.rules.unlocked;
  const block = {
    type: 'rules' as const,
    title: LABEL.yourRules,
    note: rules.isConfirmed ? LABEL.locked : undefined,
    rules: rules.rules.map(({ id, label, standing }) => ({
      id,
      label,
      state: isOver(standing) ? ('broken' as const) : ('holds' as const),
      detail: standing?.reading,
    })),
  };
  const edit = rules.isConfirmed ? [] : [links(link(LINK.editRules, 'rules', record.id))];
  return reply(say(intro), ...coverageNotes(context, rules), block, ...edit);
}

export function researchReply(context: Context): Reply {
  const { record } = context;
  const result = record.research?.result;
  if (!result) return reply(say(TEXT.research.none));

  const worries = result.checks.filter(({ tone }) => tone !== 'good').slice(0, 2);
  const notes = worries.map(({ tone, text }) => note(NOTE.worthKnowing, text, tone === 'bad' ? 'negative' : 'warning'));
  return reply(say(result.headline), ...coverageNotes(context, { isConfirmed: true }).slice(0, 1), ...notes, links(link(LINK.openTheResults, 'report', record.id)));
}

export function helpReply({ isTrading }: { isTrading: boolean }): Reply {
  const trading = isTrading ? TEXT.help.whenTrading : '';
  return reply(
    say(`${TEXT.help.intro}${trading}${TEXT.help.cannot}`),
    offer(CHIP.howIsItDoing, CHIP.whatAreMyRules, ...(isTrading ? [CHIP.whatDoIHold] : [])),
  );
}
