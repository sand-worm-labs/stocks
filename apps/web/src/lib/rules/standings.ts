import { RULE_STATE } from "@/constants/rules";
import type { Rule } from "@/types/rules";

import type { RuleReading } from "./readings";

// How a rule about buying or selling stands today, as the API works it out. The web app draws it and computes none of it.
export type Standing = {
  reading: string;
  closeness?: number;
  isBroken: boolean;
};

// By the rule's place in the strategy's rules, which both apps number from the same list
export type Standings = Map<number, Standing>;

export const standingsFrom = (
  rules: { id: number; standing?: Standing }[]
): Standings =>
  new Map(
    rules.flatMap(({ id, standing }) => (standing ? [[id, standing]] : []))
  );

const isOver = ({ isBroken, closeness }: Standing) =>
  isBroken || (closeness !== undefined && closeness > 1);

export function withStanding(rule: Rule, standings: Standings): Rule {
  const standing = rule.trade && standings.get(rule.id);
  if (!standing) return rule;
  const state = isOver(standing) ? RULE_STATE.broken : RULE_STATE.holds;
  return { ...rule, state };
}

export const withStandings = (
  readings: RuleReading[],
  standings: Standings
): RuleReading[] =>
  readings.map(one => {
    const standing = one.rule.trade && standings.get(one.rule.id);
    if (!standing) return one;
    const { reading, closeness, isBroken } = standing;
    const rule = withStanding(one.rule, standings);
    return { rule, reading, closeness, broken: isBroken };
  });
