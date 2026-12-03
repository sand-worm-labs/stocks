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
