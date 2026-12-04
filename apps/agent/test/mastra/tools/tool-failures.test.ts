import { afterEach, describe, expect, it, vi } from "vitest";

import { reportFailures } from "../../../src/mastra/tools/tool-failures";

afterEach(() => void vi.restoreAllMocks());

describe("a tool that fails", () => {
  it("is logged with why, and still fails for the model to read", async () => {
    const written = vi.spyOn(console, "error").mockImplementation(() => {});
    const refusal = new Error("It isn't waiting for research");
    const tools = { stocks_log_research: { execute: () => reject(refusal) } };

    const { stocks_log_research } = reportFailures(tools, "r1");

    await expect(run(stocks_log_research)).rejects.toBe(refusal);
    expect(JSON.parse(String(written.mock.calls[0]?.[0]))).toMatchObject({
      requestId: "r1",
      tool: "stocks_log_research",
      error: "It isn't waiting for research",
    });
  });

  it("is left alone when it works", async () => {
    const tools = { stocks_sell: { execute: () => Promise.resolve("sold") } };
    const { stocks_sell } = reportFailures(tools, "r1");
    await expect(run(stocks_sell)).resolves.toBe("sold");
  });
});

const reject = (error: Error) => Promise.reject(error);
const run = (tool: { execute: () => Promise<unknown> } | undefined) =>
  tool!.execute();
