import { executeStep } from "@/features/agent/conversation/carry-out";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";

// A confirmed tool never touches the strategy's own steps
const steps = {} as StrategyEngine["steps"];

const confirmed = async (tool: string, result: string) => {
  const step = { kind: "tool" as const, tool, args: {} };
  const answered = await executeStep(
    steps,
    "owner",
    "s1",
    step,
    async () => result
  );
  return JSON.stringify(answered.blocks);
};

describe("saying a confirmed tool is done", () => {
  it("says the backtest is running, without what the tool sent back", async () => {
    const said = await confirmed("confirm_rules", '{"stage":"researching"}');

    expect(said).toContain("the backtest is running");
    expect(said).not.toContain("researching");
  });

  it("leaves out an answer that is data", async () => {
    const said = await confirmed("delete_notebook", '{"deleted":true}');

    expect(said).toContain("Done: Delete notebook.");
    expect(said).not.toContain("deleted");
  });

  it("shows an answer that is words", async () => {
    const said = await confirmed("delete_notebook", "The notebook is gone.");

    expect(said).toContain("The notebook is gone.");
  });
});
