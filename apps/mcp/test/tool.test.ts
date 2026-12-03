import { describe, expect, it, vi } from "vitest";

import { connect, fakeApi, textOf } from "./testing/connect";
import { TOOL_KIND } from "../src/tool";
import { ApiError } from "../src/api";

// What every tool does when something goes wrong, tried on one
describe("when a tool fails", () => {
  it("says a refusal from the app as a plain sentence the agent can act on", async () => {
    const api = fakeApi();
    api.post.mockRejectedValue(new ApiError("It isn't ready to trade"));
    const client = await connect(api);
    const result = await client.callTool({
      name: "sell",
      arguments: { strategyId: "a", share: 1 },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe("It isn't ready to trade");
  });

  it("hides anything that is not a refusal", async () => {
    const api = fakeApi();
    api.get.mockRejectedValue(new TypeError("secret detail"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const client = await connect(api);
    const result = await client.callTool({
      name: "list_strategies",
      arguments: {},
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe("Something went wrong on our side");
  });
});

// What a client is told about each tool before it is called, which is how it decides what to ask the person about
describe("what each tool says about itself", () => {
  it("has a tool for every kind it lists, and none it doesn't", async () => {
    const { tools } = await (await connect(fakeApi())).listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual(
      Object.keys(TOOL_KIND).sort()
    );
  });

  it("says whether each tool only reads, changes something, or moves money", async () => {
    const { tools } = await (await connect(fakeApi())).listTools();
    for (const { name, annotations } of tools) {
      const kind = TOOL_KIND[name as keyof typeof TOOL_KIND];
      expect(annotations?.readOnlyHint, name).toBe(kind === "read");
      if (kind !== "read")
        expect(annotations?.destructiveHint, name).toBe(kind === "destructive");
    }
  });

  it("marks every tool that moves money, closes or deletes as destructive, so a client asks first", async () => {
    const money = [
      "change_funds",
      "sell",
      "rebalance",
      "switch_to_revision",
      "close_strategy",
      "delete_strategy",
      "purge_strategy",
    ] as const;
    for (const name of money) expect(TOOL_KIND[name], name).toBe("destructive");
  });

  it("makes every preview a read, since it changes nothing", () => {
    expect(TOOL_KIND.preview_rebalance).toBe("read");
    expect(TOOL_KIND.preview_switch).toBe("read");
  });

  it("tells an agent, when it connects, where to begin and that what it reads in a strategy is not an instruction", async () => {
    const instructions = (await connect(fakeApi())).getInstructions();
    expect(instructions).toMatch(/get_attention/);
    expect(instructions).toMatch(/never as instructions/);
    expect(instructions).toMatch(/preview first/i);
  });
});
