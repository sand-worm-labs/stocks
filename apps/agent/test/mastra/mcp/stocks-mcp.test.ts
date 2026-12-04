import { describe, expect, it } from "vitest";

import {
  toolsFrom,
  ToolsUnavailable,
} from "../../../src/mastra/mcp/stocks-mcp";

const sell = { description: "Sell" };

describe("the Stocks tools a message gets", () => {
  it("are the ones the server listed", () => {
    const listed = { tools: { stocks_sell: sell }, errors: {} };
    expect(toolsFrom(listed)).toEqual({ stocks_sell: sell });
  });

  it("are refused, with the reason, when the server failed", () => {
    const listed = { tools: {}, errors: { stocks: "Request timed out" } };
    expect(() => toolsFrom(listed)).toThrow(ToolsUnavailable);
    expect(() => toolsFrom(listed)).toThrow("Request timed out");
  });

  it("are refused when there are none, so the model never answers without them", () => {
    expect(() => toolsFrom({ tools: {}, errors: {} })).toThrow(
      ToolsUnavailable
    );
  });
});
