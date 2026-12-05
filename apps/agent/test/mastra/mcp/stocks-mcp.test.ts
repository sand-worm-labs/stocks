import { describe, expect, it } from "vitest";

import {
  pickChatTools,
  readListedTools,
  ToolsUnavailable,
} from "../../../src/mastra/mcp/stocks-mcp";

const sell = { description: "Sell" };

describe("the Stocks tools a message gets", () => {
  it("are the ones the server listed", () => {
    const listed = { tools: { stocks_sell: sell }, errors: {} };
    expect(readListedTools(listed)).toEqual({ stocks_sell: sell });
  });

  it("are refused, with the reason, when the server failed", () => {
    const listed = { tools: {}, errors: { stocks: "Request timed out" } };
    expect(() => readListedTools(listed)).toThrow(ToolsUnavailable);
    expect(() => readListedTools(listed)).toThrow("Request timed out");
  });

  it("are refused when there are none, so the model never answers without them", () => {
    expect(() => readListedTools({ tools: {}, errors: {} })).toThrow(
      ToolsUnavailable
    );
  });
});

describe("the tools the app's own chat agent is given", () => {
  it("can start a backtest but not hand one back", () => {
    const tools = { stocks_confirm_rules: sell, stocks_submit_research: sell };
    expect(Object.keys(pickChatTools(tools))).toEqual(["stocks_confirm_rules"]);
  });

  it("can't copy the chat into itself or make a second strategy", () => {
    const tools = {
      stocks_get_rules: sell,
      stocks_save_reply: sell,
      stocks_log_research: sell,
      stocks_create_strategy: sell,
    };
    expect(Object.keys(pickChatTools(tools))).toEqual(["stocks_get_rules"]);
  });
});
