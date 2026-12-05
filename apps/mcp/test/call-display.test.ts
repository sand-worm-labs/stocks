import { describe, expect, it } from "vitest";

import { describeCall } from "../src/call-display";
import { TOOL_KIND } from "../src/tool";

// How each step reads in the strategy's chat
describe("how a call reads in the chat", () => {
  it.each([
    ["get_rules", {}, "", "Read the rules"],
    ["get_status", {}, "", "Checked how it is doing"],
    ["confirm_rules", {}, "", "Locked the rules and started the backtest"],
    [
      "rename_strategy",
      { name: "Steady payers" },
      "",
      'Renamed it to "Steady payers"',
    ],
    ["change_funds", { direction: "add", amount: 250 }, "", "Added $250"],
    [
      "change_funds",
      { direction: "remove", amount: 1500 },
      "",
      "Took out $1,500",
    ],
    [
      "sell",
      { symbols: ["NVDAc", "TSLAc"], share: 0.5 },
      "",
      "Sold NVDAc, TSLAc (50%)",
    ],
    ["sell", {}, "", "Sold stocks"],
    [
      "close_strategy",
      {},
      "",
      "Closed it: everything sold and the cash taken out",
    ],
  ])("%s is said as a plain sentence", (tool, args, result, said) => {
    expect(describeCall(tool, args, result, false)).toBe(said);
  });

  it("says only what a rules edit changed", () => {
    const result = JSON.stringify({
      changes: ["Stop-loss 10% → Stop-loss 15%", "removed Ask before buying"],
    });
    expect(describeCall("edit_rules", {}, result, false)).toBe(
      "Changed the rules: Stop-loss 10% → Stop-loss 15%; removed Ask before buying"
    );
  });

  it("says so when a rules edit changed nothing", () => {
    expect(
      describeCall("edit_rules", {}, JSON.stringify({ changes: [] }), false)
    ).toBe("Saved the rules, with nothing changed");
  });

  it("says an added rule in plain words", () => {
    expect(
      describeCall(
        "add_rule",
        { rule: { type: "stop-loss", limit: 0.1 } },
        "",
        false
      )
    ).toBe("Added a rule: sell a stock that falls 10%");
  });

  it("says a new version as what it leaves out and what it adds, and that the first stays", () => {
    expect(
      describeCall(
        "revise_strategy",
        { remove: ["SNDKc"], add: ["TTWOc"] },
        "",
        false
      )
    ).toBe(
      "Made a new version without SNDKc and with TTWOc, and left the first as it was"
    );
  });

  it("says a strategy it has just made by the name the app gave it", () => {
    const made = JSON.stringify({ id: "x", name: "Steady payers" });
    expect(
      describeCall(
        "create_strategy",
        { brief: "steady dividend payers" },
        made,
        false
      )
    ).toBe(
      'Made a strategy called "Steady payers" from the idea "steady dividend payers"'
    );
  });

  it("shortens a long idea", () => {
    const said = describeCall(
      "create_strategy",
      { brief: "x".repeat(200) },
      "{}",
      false
    );
    expect(said.length).toBeLessThan(120);
    expect(said).toContain("…");
  });

  it("says a refusal as the app said it", () => {
    expect(
      describeCall(
        "edit_rules",
        {},
        "The rules are locked\nand cannot change",
        true
      )
    ).toBe("edit rules failed: The rules are locked");
  });

  it("still says something for a tool it has no sentence for", () => {
    expect(describeCall("some_new_tool", {}, "", false)).toBe(
      "Called some new tool"
    );
  });

  it("has a sentence for every tool that is about one strategy", () => {
    const aboutOne = Object.keys(TOOL_KIND).filter(
      tool =>
        ![
          "list_strategies",
          "list_trash",
          "get_attention",
          "list_stocks",
          "get_stock",
          "get_market_summary",
          "list_research_requests",
          "save_reply",
          "log_research",
          "list_baskets",
          "get_basket",
          "create_basket",
          "update_basket",
          "delete_basket",
          "list_investments",
          "get_investment",
        ].includes(tool)
    );
    for (const tool of aboutOne)
      expect(
        describeCall(tool, { strategyId: "s" }, "{}", false),
        tool
      ).not.toMatch(/^Called /);
  });
});
