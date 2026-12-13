import type { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import type { StocksService } from "@/features/market/stocks.service";
import type { ResearchChatLogService } from "@/features/strategies/research-chat-log.service";
import { StrategiesController } from "@/features/strategies/strategies.controller";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";

const confirmRules = jest.fn().mockResolvedValue({ stage: "researching" });
const startResearch = jest.fn();
const controller = new StrategiesController(
  { steps: { confirmRules }, startResearch } as unknown as StrategyEngine,
  {} as StocksService,
  {
    tokenOf: jest.fn().mockResolvedValue("their-token"),
  } as unknown as SandwormSession,
  {} as ResearchChatLogService
);

const ownerId = "user-1";

beforeEach(() => jest.clearAllMocks());

describe("who runs the backtest when the rules are confirmed", () => {
  it.each([
    ["the person", { ownerId, isAgent: false, isAppAgent: false }],
    ["the app's own agent", { ownerId, isAgent: true, isAppAgent: true }],
  ])("is started here when %s confirms", async (_, caller) => {
    await controller.confirm(caller, "s1");
    expect(startResearch).toHaveBeenCalledWith(ownerId, "s1", {
      sandwormToken: "their-token",
    });
  });

  it("is left to an outside agent, which hands it back", async () => {
    const caller = { ownerId, isAgent: true, isAppAgent: false };
    await controller.confirm(caller, "s1", { periodDays: 90 });
    expect(confirmRules).toHaveBeenCalledWith(
      ownerId,
      "s1",
      { submittedByAgent: true },
      { periodDays: 90 }
    );
    expect(startResearch).not.toHaveBeenCalled();
  });
});
