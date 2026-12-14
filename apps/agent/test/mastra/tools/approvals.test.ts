import { describe, expect, it } from "vitest";

import {
  gateDestructive,
  summarize,
  type Proposal,
} from "../../../src/mastra/tools/approvals";
import { isDestructive } from "../../../src/mastra/mcp/stocks-mcp";

const destructive = { mcp: { annotations: { destructiveHint: true } } };
const readOnly = { mcp: { annotations: { readOnlyHint: true } } };

describe("which tools wait for the person", () => {
  it("is one that moves money or can't be put back", () => {
    expect(isDestructive(destructive)).toBe(true);
    expect(isDestructive(readOnly)).toBe(false);
    expect(isDestructive({})).toBe(false);
  });
});

describe("what the model is given", () => {
  const ran: string[] = [];
  const tools = () => ({
    stocks_get_status: {
      ...readOnly,
      execute: async (_input?: Record<string, unknown>) => (
        ran.push("get_status"),
        "status"
      ),
    },
    stocks_sell: {
      ...destructive,
      execute: async (_input?: Record<string, unknown>) => (
        ran.push("sell"),
        "sold"
      ),
    },
  });

  it("is every tool, and reading one still reads", async () => {
    const proposals: Proposal[] = [];
    const given = gateDestructive(tools(), "s1", proposals);
    expect(Object.keys(given)).toEqual(["stocks_get_status", "stocks_sell"]);
    expect(await given.stocks_get_status!.execute()).toBe("status");
  });

  it("records a step that moves money instead of doing it", async () => {
    const proposals: Proposal[] = [];
    const given = gateDestructive(tools(), "s1", proposals);
    ran.length = 0;

    const said = await given.stocks_sell!.execute({
      symbols: ["AAPLc"],
      share: 0.5,
    });

    expect(ran).toEqual([]);
    expect(said).toContain("Not done yet");
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({
      tool: "sell",
      args: { strategyId: "s1", symbols: ["AAPLc"], share: 0.5 },
      title: "Sell",
    });
  });

  it("names the chat's strategy only where the model named none", async () => {
    const proposals: Proposal[] = [];
    const given = gateDestructive(tools(), "s1", proposals);
    await given.stocks_sell!.execute({ strategyId: "other", share: 1 });
    expect(proposals[0]?.args.strategyId).toBe("other");
  });

  it("records the same step once, however often it is asked for", async () => {
    const proposals: Proposal[] = [];
    const given = gateDestructive(tools(), "s1", proposals);
    await given.stocks_sell!.execute({ share: 1 });
    await given.stocks_sell!.execute({ share: 1 });
    expect(proposals).toHaveLength(1);
  });
});

describe("what the person is shown to confirm", () => {
  it("is spelled out from the call, with a long value cut short", () => {
    const { title, rows } = summarize("change_funds", {
      direction: "add",
      amount: 100,
      approval: "x".repeat(300),
    });
    expect(title).toBe("Change funds");
    expect(rows[0]).toEqual({ label: "Direction", value: "add" });
    expect(rows[1]).toEqual({ label: "Amount", value: "100" });
    expect(rows[2]?.value.length).toBeLessThan(100);
  });
});

describe("Sandworm's tools", () => {
  const tools = () => ({
    stocks_get_notebook: { execute: async () => "read" },
    stocks_delete_notebook: {
      execute: async (_input?: Record<string, unknown>) => "deleted",
    },
    stocks_set_env_vars: {
      execute: async (_input?: Record<string, unknown>) => "set",
    },
  });

  it("are all there, and the ones that can't be taken back wait", async () => {
    const proposals: Proposal[] = [];
    const given = gateDestructive(tools(), "s1", proposals);

    expect(Object.keys(given)).toHaveLength(3);
    expect(await given.stocks_get_notebook!.execute()).toBe("read");
    await given.stocks_delete_notebook!.execute({ notebookId: "n1" });
    // Not a Stocks tool, so no strategy is added to what it is asked to do
    expect(proposals).toMatchObject([
      { tool: "delete_notebook", args: { notebookId: "n1" } },
    ]);
    expect(proposals[0]!.args).not.toHaveProperty("strategyId");
  });

  it("never show a secret's value on the card", async () => {
    const proposals: Proposal[] = [];
    const given = gateDestructive(tools(), "s1", proposals);

    await given.stocks_set_env_vars!.execute({
      variables: [{ name: "API_KEY", value: "very-secret" }],
    });

    expect(JSON.stringify(proposals[0]!.rows)).toContain("API_KEY");
    expect(JSON.stringify(proposals[0]!.rows)).not.toContain("very-secret");
  });
});

describe("locking the rules", () => {
  it("waits for the person, on a card that says what it does", async () => {
    const proposals: Proposal[] = [];
    let didRun = false;
    const tools = {
      stocks_confirm_rules: {
        execute: async (_input?: Record<string, unknown>) => (didRun = true),
      },
    };

    const given = gateDestructive(tools, "s1", proposals);
    await given.stocks_confirm_rules!.execute({ request: "Confirm them now" });

    expect(didRun).toBe(false);
    expect(proposals[0]!.args).toEqual({ strategyId: "s1" });
    expect(proposals[0]!.rows[0]).toEqual({
      label: "What happens",
      value: "Locks the rules and runs the backtest",
    });
    expect(proposals[0]!.rows[1]).toEqual({
      label: "Period tested",
      value: "The last 3 years",
    });
  });

  it("shows the period they asked for, and runs the step with it", async () => {
    const proposals: Proposal[] = [];
    const tools = {
      stocks_confirm_rules: {
        execute: async (_input?: Record<string, unknown>) => "run",
      },
    };

    const given = gateDestructive(tools, "s1", proposals);
    await given.stocks_confirm_rules!.execute({ periodDays: 90 });

    expect(proposals[0]!.args).toEqual({ strategyId: "s1", periodDays: 90 });
    expect(proposals[0]!.rows).toContainEqual({
      label: "Period tested",
      value: "The last 90 days",
    });
  });

  it("spells out every setting of a backtest run again", async () => {
    const proposals: Proposal[] = [];
    const tools = {
      stocks_rerun_backtest: {
        execute: async (_input?: Record<string, unknown>) => "run",
      },
    };

    const given = gateDestructive(tools, "s1", proposals);
    await given.stocks_rerun_backtest!.execute({
      periodDays: 365,
      endDate: "2025-12-31",
      rebalanceDays: 63,
      slippage: 0.005,
    });

    expect(proposals[0]!.rows.slice(1, 4)).toEqual([
      { label: "Period tested", value: "365 days up to 2025-12-31" },
      { label: "Rebalanced", value: "Every 63 trading days" },
      { label: "Slippage allowed", value: "0.5%" },
    ]);
  });
});
