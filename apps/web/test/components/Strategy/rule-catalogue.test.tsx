import { render } from "@testing-library/react";
import type { ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";

import { ModelRules } from "@/components/Strategy/ModelRules";
import { StrategyCanvas } from "@/components/Strategy/StrategyCanvas";
import { getField } from "@/lib/rules/edit";
import {
  checkRules,
  describeRule,
  explainRule,
  type RuleSpec,
  rulesSchema,
} from "@/lib/rules/spec";
import { strategySchema } from "@/lib/strategy/schema";
import type { Portfolio } from "@/types/portfolios";
import type { Strategy } from "@/types/strategy";

import catalogue from "../../fixtures/trading-rules.json";

// The real canvas measures its boxes, which a test's page can't, so each box is drawn here as the component the canvas would draw it with
vi.mock("@/components/Strategy/FlowCanvas", () => ({
  FlowCanvas: ({
    nodes,
    nodeTypes,
  }: {
    nodes: { id: string; type: string; data: unknown }[];
    nodeTypes: Record<string, ComponentType<never>>;
  }) => (
    <div>
      {nodes.map(({ id, type, data }) => {
        const Box = nodeTypes[type] as ComponentType<{
          id: string;
          data: unknown;
        }>;
        return <Box key={id} id={id} data={data} />;
      })}
    </div>
  ),
}));
vi.mock("@xyflow/react", async original => ({
  ...(await original<object>()),
  Handle: () => null,
}));

const rules = catalogue.rules as RuleSpec[];
const actions = catalogue.actions as Strategy[];
const portfolio = {
  id: "p",
  name: "Test",
  status: "draft",
  holdings: [],
  series: [],
  cash: 0,
} as unknown as Portfolio;
const plain: Strategy = {
  name: "Basket",
  schedule: "monthly",
  root: { type: "asset", symbol: "AAPLc" },
};
// What a sentence built from a missing value looks like
const BROKEN_WORDS = /undefined|NaN|\[object|Infinity|null/;

const draw = (strategy: Strategy, set: RuleSpec[]) => {
  const readings = checkRules(portfolio, set, []);
  const onRule = { change: vi.fn(), remove: vi.fn(), replace: vi.fn() };
  const diagram = render(
    <StrategyCanvas strategy={strategy} readings={readings} onRule={onRule} />
  );
  const words = render(<ModelRules strategy={strategy} readings={readings} />);
  return {
    diagram: diagram.container.textContent ?? "",
    words: words.container.textContent ?? "",
    page: diagram,
  };
};

describe("the catalogue of 100 trading rules", () => {
  it("holds 100 different rules the app accepts, each said in its own words", () => {
    expect(rules).toHaveLength(100);
    expect(new Set(rules.map(rule => JSON.stringify(rule))).size).toBe(100);
    for (const rule of rules)
      expect(rulesSchema.safeParse([rule]).success, JSON.stringify(rule)).toBe(
        true
      );
    expect(new Set(rules.map(describeRule)).size).toBe(100);
  });

  it.each(rules.map(rule => [describeRule(rule), rule] as const))(
    "draws: %s",
    (label, rule) => {
      const { diagram, words, page } = draw(plain, [rule]);

      // The diagram puts "Never" before the title, so the title itself drops it
      const title =
        rule.type === "condition" && rule.mode === "never"
          ? label.replace(/^No trading/, "Trade")
          : label;
      expect(diagram).toContain(title);
      expect(words.length).toBeGreaterThan(0);
      for (const text of [label, explainRule(rule).text, diagram, words])
        expect(text).not.toMatch(BROKEN_WORDS);
      // A rule set by a number has its box to change it, and trading days their picker
      if (getField(rule))
        expect(page.getByLabelText(`${label}, set by`)).toBeTruthy();
      if (rule.type === "schedule")
        expect(page.getByLabelText("Change the trading days")).toBeTruthy();
    }
  );

  it.each(actions.map(strategy => [strategy.name, strategy] as const))(
    "draws the trade diagram: %s",
    (_, strategy) => {
      expect(strategySchema.safeParse(strategy).success).toBe(true);
      const { diagram, words } = draw(strategy, [
        { type: "budget", amount: 500 },
      ]);

      expect(diagram.length).toBeGreaterThan(0);
      for (const text of [diagram, words])
        expect(text).not.toMatch(BROKEN_WORDS);
    }
  );

  it("draws twenty of them together, the most a strategy can carry", () => {
    const set = rules.filter(rule => rule.type === "condition").slice(0, 20);
    const { diagram } = draw(plain, set);

    for (const rule of set)
      expect(diagram).toContain(
        describeRule(rule).replace(/^No trading/, "Trade")
      );
  });
});
