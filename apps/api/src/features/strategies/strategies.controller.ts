import { focusReport } from "@/features/strategies/design/left-out";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { StocksService } from "@/features/market/stocks.service";
import { listRecordActivity } from "@/features/activity/strategy-activity";
import { describeRecordCoverage } from "@/features/strategies/brief/idea-coverage";
import { listSymbols } from "@/features/strategies/language/evaluate";
import { getAppOrigin } from "@/features/auth/core/request";
import { signReportShare } from "@/features/auth/core/token";
import { packForIdea } from "@/features/research/idea-pack";
import { isSandwormLink } from "@/features/research/sandworm-link";
import {
  testSettingsSchema,
  type TestSettings,
} from "@/features/research/test-settings";
import {
  MOST_TEXT,
  MOST_THINKING,
} from "@/features/research/types/research-chat.types";
import type { RulesSetBy } from "@/features/strategies/rules/rules-edit";
import { buildRuleAnswer } from "@/features/strategies/rules/rule-changes";
import { ruleSchema, rulesSchema } from "@/features/strategies/rules/spec";
import { buildRulesView } from "@/features/strategies/rules/rules-view";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import { checkPrices } from "@/features/money/price-checks";
import {
  isWalletStrategy,
  toPoolPrices,
  priceStocks,
  toValuedRecord,
} from "@/features/money/venue-prices";
import {
  BRIEF_MAX_LENGTH,
  StrategyError,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import {
  findAttentionAcross,
  summarizeStatus,
} from "@/features/strategies/lifecycle/strategy-attention";
import {
  toBriefView,
  isInResearch,
  toListedView,
  report,
  toTrashedView,
} from "@/features/strategies/lifecycle/strategy-view";
import {
  changeFunds,
  fundsSchema,
  sellSchema,
  sellStocks,
} from "@/features/strategies/trading/money";
import {
  MIN_BUY_AMOUNT,
  TESTNET_DEPOSIT_MAX,
} from "@/features/strategies/trading/trade.constants";
import {
  confirmSchema,
  confirmTrade,
} from "@/features/strategies/trading/wallet/confirm";
import {
  PlanRequest,
  planSchema,
} from "@/features/strategies/trading/wallet/plan";
import { planWalletAction } from "@/features/strategies/trading/wallet/plan-action";

import { ResearchChatLogService } from "./research-chat-log.service";
import { StrategyEngine } from "./strategy-engine.service";
import { Queued } from "@/features/strategies/queue/queued.interceptor";

const SWITCH_UNAVAILABLE =
  "Switching isn't available now that buys use real test USDC: close the old strategy, then buy the revision";

// `rules` are for an AI that has read the idea itself and starts the strategy from the rules it made
// `isDesignedLive` starts it blank, for the person's AI to design while they watch (POST /strategies/:id/design). An agent that sends its own
// rules, or none, gets it designed at once.
const createSchema = z.object({
  brief: z.string().min(1).max(BRIEF_MAX_LENGTH),
  rules: rulesSchema.optional(),
  isDesignedLive: z.boolean().optional(),
});
const renameSchema = z.object({ name: z.string().min(1).max(200) });
const setBy = (isAgent: boolean): RulesSetBy => (isAgent ? "agent" : "person");

const editSchema = z.object({ rules: rulesSchema });
const addSchema = z.object({ rule: ruleSchema });
// The kind of rule, and whatever else of it picks one out
const removeSchema = z.object({
  rule: z.object({ type: z.nativeEnum(RULE_TYPE) }).passthrough(),
});
const reviseSchema = z.object({
  remove: z.array(z.string().min(1).max(32)).max(20).optional(),
  add: z.array(z.string().min(1).max(32)).max(20).optional(),
  rules: rulesSchema.optional(),
});
// What a preview gave, to be given back to apply exactly what was shown
const approvalSchema = z.object({
  approval: z.string().min(1).max(2000).optional(),
});
const skipSchema = z.object({
  amount: z.number().min(MIN_BUY_AMOUNT).max(TESTNET_DEPOSIT_MAX).optional(),
});
const purgeSchema = z.object({ confirmName: z.string().min(1).max(200) });
// `result` is checked in full by the strategy steps, which say what is wrong with it; here it is only required to be there
const handBackSchema = z.object({ result: z.unknown() });

// What an agent tells of its work as it goes: each thing is bounded, as some of it is written by a model
const partSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("thinking"),
    text: z.string().trim().min(1).max(MOST_THINKING),
  }),
  z.object({
    type: z.literal("action"),
    state: z.enum(["making", "made", "ran"]),
    title: z.string().trim().min(1).max(120),
    blockType: z.string().max(30).optional(),
  }),
  z.object({
    type: z.literal("text"),
    text: z.string().trim().min(1).max(MOST_TEXT),
  }),
  z.object({
    type: z.literal("error"),
    message: z.string().trim().min(1).max(300),
  }),
]);
const logSchema = z.object({
  parts: z.array(partSchema).max(20),
  status: z.enum(["running", "failed"]).optional(),
  notebookUrl: z.string().url().max(500).optional(),
});

const words = z.array(z.string().trim().min(1).max(40)).max(12);
const focusSchema = z.object({
  goal: z.string().trim().min(1).max(120).optional(),
  horizon: z.string().trim().min(1).max(60).optional(),
  include: words.optional(),
  avoid: words.optional(),
  add: words.optional(),
  remove: words.optional(),
});

// Everything a person, or their agent, does with their strategies. Each step checks that the strategy is theirs and is at the point the step
// belongs to.
@ApiTags("Strategies")
@ForPeople()
@Controller("strategies")
export class StrategiesController {
  constructor(
    private readonly engine: StrategyEngine,
    private readonly stocks: StocksService,
    private readonly sandworm: SandwormSession,
    private readonly chatLog: ResearchChatLogService
  ) {}

  // Everything this person has made, newest first
  @Get()
  async list(@Asking() { ownerId }: Caller) {
    const records = await this.engine.steps.list(ownerId);
    return records.map(toListedView);
  }

  // What this person has deleted, which is kept for 30 days and can be put back
  @Get("trash")
  async listTrash(@Asking() { ownerId }: Caller) {
    const records = await this.engine.steps.listRemoved(ownerId);
    return records.map(toTrashedView);
  }

  @Post()
  async create(
    @Asking() { ownerId, isAgent }: Caller,
    @Body(new ZodPipe(createSchema)) body: z.infer<typeof createSchema>
  ) {
    const { brief, rules, isDesignedLive } = body;
    const record = await this.engine.steps.create(ownerId, brief, {
      rules,
      setBy: setBy(isAgent),
      isDesignedLive: isDesignedLive && !rules,
    });
    // What the idea turned into, so an agent can tell the person at once if what they asked for isn't on Base
    const getIdeaMarket = await this.stocks.readMarket();
    return {
      id: record.id,
      name: record.name,
      coverage: describeRecordCoverage(record, getIdeaMarket),
    };
  }

  @Get("research")
  async listResearching(@Asking() { ownerId }: Caller) {
    const records = await this.engine.steps.list(ownerId);
    const strategies = records
      .filter(isInResearch)
      .map(({ id, name, stage }) => ({ id, name, stage }));
    return { strategies };
  }

  // Strategies whose rules are confirmed and that are waiting for someone to do the research and hand it back
  @Get("waiting")
  async listWaiting(@Asking() { ownerId }: Caller) {
    const records = await this.engine.steps.waitingForResearch(ownerId);
    const getIdeaMarket = await this.stocks.readMarket();
    return records.map(record => ({
      ...toBriefView(record),
      coverage: describeRecordCoverage(record, getIdeaMarket),
    }));
  }

  // Which strategies need something from this person or their agent, so a session that starts cold knows where to begin
  @Get("attention")
  async listAttention(@Asking() { ownerId }: Caller) {
    const records = await this.engine.steps.list(ownerId);
    const getIdeaMarket = await this.stocks.readMarket();
    const pools = await this.engine.readPoolPrices(records);
    return findAttentionAcross(
      records,
      getIdeaMarket.stocks,
      new Date(),
      pools
    );
  }

  @Get(":id")
  async getOne(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const record = await this.engine.steps.getOwned(ownerId, id);
    const pools = await this.engine.readPoolsOf([record]);
    const getIdeaMarket = await this.stocks.readPrices();
    const held =
      record.status === "live" && isWalletStrategy(record)
        ? record.holdings
        : [];
    // What is wrong with a price goes with the figures, so an agent can't pass them on as sound
    return {
      ...report(toValuedRecord(record, toPoolPrices(pools))),
      priceChecks: checkPrices(held, pools, getIdeaMarket),
    };
  }

  // A strategy in a few lines: where it is, what it is worth, how it is spread and what to do next. `:id` alone gives all of it.
  @Get(":id/status")
  async getStatus(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const record = await this.engine.steps.getOwned(ownerId, id);
    const getIdeaMarket = await this.stocks.readMarket();
    const pools = await this.engine.readPoolPrices([record]);
    return summarizeStatus(
      record,
      priceStocks(record, getIdeaMarket.stocks, pools)
    );
  }

  // What the market on Base holds for the strategy's idea, found by what each stock is: for whoever researches it
  @Get(":id/market")
  async getIdeaMarket(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const record = await this.engine.steps.getOwned(ownerId, id);
    return packForIdea(record.brief, await this.stocks.readMarket());
  }

  @Patch(":id")
  @Queued()
  async rename(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(renameSchema)) body: z.infer<typeof renameSchema>
  ) {
    const { name } = await this.engine.steps.rename(ownerId, id, body.name);
    return { name };
  }

  // Ends a trading strategy: everything is sold at today's prices and the cash is taken out. Only then can it be deleted.
  // A new strategy from one that has results, with some of its stocks taken out or put in, or its rules changed. The one it was made from is
  // not touched; the new one is read and confirmed like any other.
  @Post(":id/revise")
  @Queued()
  async revise(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(reviseSchema)) body: z.infer<typeof reviseSchema>
  ) {
    const record = await this.engine.steps.revise(ownerId, id, body);
    return {
      id: record.id,
      name: record.name,
      stage: record.stage,
      basedOn: record.basedOn,
    };
  }

  // A revision set beside the strategy it was made from, number by number
  @Get(":id/compare")
  async compare(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.engine.steps.compare(ownerId, id);
  }

  // What putting a trading strategy back inside its band and its cap would trade. Nothing is traded: the approval it gives is for applying it.
  @Post(":id/rebalance/preview")
  @HttpCode(200)
  async previewRebalance(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string
  ) {
    return this.engine.steps.previewRebalance(ownerId, id);
  }

  @Post(":id/rebalance")
  @HttpCode(200)
  @Queued()
  async rebalance(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(approvalSchema)) body: z.infer<typeof approvalSchema>
  ) {
    const { lines, plan } = await this.engine.steps.applyRebalance(
      ownerId,
      id,
      body.approval
    );
    return {
      traded: lines.length,
      fees: plan.fees,
      after: plan.after,
      cashAfter: plan.cashAfter,
    };
  }

  // Switching started the revision with simulated money, and buys now spend real test USDC from the person's wallet, so it is refused until
  // it can be done from the wallet
  @Post(":id/switch/preview")
  @HttpCode(200)
  previewSwitch() {
    throw new StrategyError(SWITCH_UNAVAILABLE, 409);
  }

  @Post(":id/switch")
  @HttpCode(200)
  switchTo() {
    throw new StrategyError(SWITCH_UNAVAILABLE, 409);
  }

  @Post(":id/close")
  @HttpCode(200)
  @Queued()
  async close(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const { record, takenOut } = await this.engine.steps.close(ownerId, id);
    return { status: record.status, closedAt: record.closedAt, takenOut };
  }

  // Puts a strategy in the trash. One that is still trading is refused: it holds money, so it is closed first.
  @Delete(":id")
  @Queued()
  async remove(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const { deletedAt } = await this.engine.steps.remove(ownerId, id);
    return { deletedAt };
  }

  @Post(":id/restore")
  @HttpCode(200)
  @Queued()
  async restore(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    await this.engine.steps.restore(ownerId, id);
    return { ok: true };
  }

  // Deletes what is in the trash for good, with its chat, activity and ledger. It needs the strategy's name, so it can't be done by a slip.
  @Post(":id/purge")
  @HttpCode(200)
  @Queued()
  async purge(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(purgeSchema)) body: z.infer<typeof purgeSchema>
  ) {
    await this.engine.steps.purge(ownerId, id, body.confirmName);
    return { ok: true };
  }

  @Get(":id/activity")
  async listActivity(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const record = await this.engine.steps.getOwned(ownerId, id);
    return listRecordActivity(record).sort(
      (first, second) => Date.parse(second.at) - Date.parse(first.at)
    );
  }

  // What was asked for and the rules it was turned into, with how the report should come out: what research is built to
  @Get(":id/brief")
  async getBrief(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const record = await this.engine.steps.getOwned(ownerId, id);
    const getIdeaMarket = await this.stocks.readMarket();
    return {
      ...toBriefView(record),
      coverage: describeRecordCoverage(record, getIdeaMarket),
    };
  }

  @Get(":id/rules")
  async getRules(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const record = await this.engine.steps.getOwned(ownerId, id);
    const getIdeaMarket = await this.stocks.readMarket();
    // Only a trading strategy has anything to be measured against today's prices
    const stocks = record.status === "live" ? getIdeaMarket.stocks : [];
    const pools = await this.engine.readPoolPrices([record]);
    return {
      ...buildRulesView(toValuedRecord(record, pools), stocks),
      coverage: describeRecordCoverage(record, getIdeaMarket),
    };
  }

  // Replaces the rules of a strategy that hasn't traded. Changing confirmed rules drops the research done on them.
  @Put(":id/rules")
  @Queued()
  async editRules(
    @Asking() { ownerId, isAgent }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(editSchema)) body: z.infer<typeof editSchema>
  ) {
    const before = await this.engine.steps.getOwned(ownerId, id);
    const record = await this.engine.steps.editRules(
      ownerId,
      id,
      body.rules,
      setBy(isAgent)
    );
    return buildRuleAnswer(before, record);
  }

  // What a draft is for and what it invests in, said after the idea
  @Put(":id/focus")
  @Queued()
  async setFocus(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(focusSchema)) body: z.infer<typeof focusSchema>
  ) {
    const before = await this.engine.steps.getOwned(ownerId, id);
    const record = await this.engine.steps.setFocus(ownerId, id, body);
    const getIdeaMarket = await this.stocks.readMarket();
    const report = focusReport(before, record, body, getIdeaMarket);
    return { id: record.id, summary: record.summary, ...report };
  }

  // Sets one rule of a strategy that hasn't traded, the others left as they are
  @Post(":id/rules")
  @HttpCode(200)
  @Queued()
  async addRule(
    @Asking() { ownerId, isAgent }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(addSchema)) body: z.infer<typeof addSchema>
  ) {
    const before = await this.engine.steps.getOwned(ownerId, id);
    const record = await this.engine.steps.addRule(
      ownerId,
      id,
      body.rule,
      setBy(isAgent)
    );
    return buildRuleAnswer(before, record);
  }

  // Takes out the rules named, and no others
  @Post(":id/rules/remove")
  @HttpCode(200)
  @Queued()
  async removeRule(
    @Asking() { ownerId, isAgent }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(removeSchema)) body: z.infer<typeof removeSchema>
  ) {
    const before = await this.engine.steps.getOwned(ownerId, id);
    const record = await this.engine.steps.removeRule(
      ownerId,
      id,
      body.rule,
      setBy(isAgent)
    );
    return buildRuleAnswer(before, record);
  }

  // What a backtest would run with and why each setting, for a person or an agent to choose from before running it
  @Get(":id/test-plan")
  async getTestPlan(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.engine.readTestPlan(ownerId, id);
  }

  @Post(":id/confirm")
  @HttpCode(200)
  @Queued()
  async confirm(
    @Asking() caller: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(testSettingsSchema.default({}))) settings?: TestSettings
  ) {
    return this.beginResearch("confirmRules", caller, id, settings);
  }

  // Runs a finished backtest again with other settings, beside the earlier ones. Nothing about the rules changes.
  @Post(":id/rerun")
  @HttpCode(200)
  @Queued()
  async rerun(
    @Asking() caller: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(testSettingsSchema.default({}))) settings?: TestSettings
  ) {
    return this.beginResearch("rerunBacktest", caller, id, settings);
  }

  // Sets aside a run that stopped and goes back to the result before it
  @Post(":id/keep-earlier")
  @HttpCode(200)
  @Queued()
  async keepEarlier(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const { stage } = await this.engine.steps.keepEarlierResult(ownerId, id);
    return { stage };
  }

  // Ready to buy with no research and no backtest. Nothing is bought: the person's wallet signs that.
  @Post(":id/skip-research")
  @HttpCode(200)
  @Queued()
  async skipResearch(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(skipSchema)) body: z.infer<typeof skipSchema>
  ) {
    const { stage, orders } = await this.engine.steps.skipResearch(
      ownerId,
      id,
      body.amount
    );
    return { stage, orders };
  }

  // Starts research that has stopped over again
  @Post(":id/retry")
  @HttpCode(200)
  @Queued()
  async retry(@Asking() caller: Caller, @Param("id") id: string) {
    return this.beginResearch("retryResearch", caller, id);
  }

  @Post(":id/ready")
  @HttpCode(200)
  @Queued()
  async markReady(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    const { stage, research } = await this.engine.steps.finishResearch(
      ownerId,
      id
    );
    return {
      stage,
      runner: research?.runner,
      error: research?.error,
      progress: research?.progress,
    };
  }

  // The research for a strategy that is waiting for it, handed back by whoever did it. Once per strategy, and only while it is waiting.
  @Post(":id/research")
  @HttpCode(200)
  @Queued()
  async handBackResearch(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(handBackSchema)) body: z.infer<typeof handBackSchema>
  ) {
    const { stage, research } = await this.engine.steps.completeResearch(
      ownerId,
      id,
      body.result
    );
    // What the agent told of its work is settled with the research: it is finished
    if (research) await this.chatLog.finish(id, research.startedAt, "done");
    return { ok: true, stage };
  }

  // What an agent from outside is doing while it researches, told as it goes so the person can follow it from the strategy's own chat, as they
  // can in Sandworm. Added to the run's log; only while the strategy is waiting for research.
  @Post(":id/research/log")
  @HttpCode(200)
  async tellResearch(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(logSchema)) body: z.infer<typeof logSchema>
  ) {
    const { research } = await this.engine.steps.getOwned(ownerId, id);
    if (research?.mode !== "waiting" || research.result)
      throw new StrategyError("It isn't waiting for research", 409);
    if (body.notebookUrl && !isSandwormLink(body.notebookUrl))
      throw new StrategyError("The notebook link has to lead to Sandworm", 422);

    await this.chatLog.append(ownerId, id, research.startedAt, {
      ...body,
      runner: research.runner,
    });
    return { ok: true };
  }

  // A link anyone can open to read this strategy's report. Only for a strategy that has one, and only its owner can make it.
  @Post(":id/share")
  @HttpCode(200)
  async share(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Req() request: FastifyRequest
  ) {
    const { research } = await this.engine.steps.getOwned(ownerId, id);
    if (!research?.result)
      throw new StrategyError("There is no report to share yet", 409);

    const token = await signReportShare(id);
    return { url: `${getAppOrigin(request.headers)}/share/${token}` };
  }

  // What buying, selling or closing would do with the pools as they are, and the transactions the person's wallet has to send for it.
  // Nothing is sent or recorded.
  @Post(":id/wallet-trade/plan")
  @HttpCode(200)
  planWalletTrade(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(planSchema)) body: PlanRequest
  ) {
    return planWalletAction(
      this.engine.steps,
      this.engine.chain,
      ownerId,
      id,
      body,
      new Date(),
      symbols => this.stocks.readStocksWithHistory(symbols),
      this.engine.past
    );
  }

  // Records a trade the person's wallet made, read from the chain
  @Post(":id/wallet-trade/confirm")
  @HttpCode(200)
  confirmWalletTrade(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(confirmSchema)) body: z.infer<typeof confirmSchema>
  ) {
    return confirmTrade(
      this.engine.steps,
      this.engine.chain,
      ownerId,
      id,
      body
    );
  }

  // Puts money into a simulated strategy, or takes cash out of it
  @Post(":id/funds")
  @HttpCode(200)
  adjustFunds(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(fundsSchema)) body: z.infer<typeof fundsSchema>
  ) {
    return changeFunds(this.engine.steps, ownerId, id, body);
  }

  @Post(":id/sell")
  @HttpCode(200)
  sell(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(sellSchema)) body: z.infer<typeof sellSchema>
  ) {
    return sellStocks(this.engine.steps, ownerId, id, body);
  }

  private async beginResearch(
    step: "confirmRules" | "rerunBacktest" | "retryResearch",
    { ownerId, isAgent, isAppAgent }: Caller,
    id: string,
    // A retry takes none: it keeps the ones it was started with
    settings?: TestSettings
  ) {
    // An outside agent does the research itself and hands it back, so there is no Sandworm login of the person's to use and nothing to start here
    const isOutsideAgent = isAgent && !isAppAgent;
    if (isOutsideAgent) {
      const { stage } = await this.engine.steps[step](
        ownerId,
        id,
        { submittedByAgent: true },
        settings
      );
      return { stage };
    }
    const sandwormToken = await this.sandworm.tokenOf(ownerId);
    const { stage } = await this.engine.steps[step](
      ownerId,
      id,
      { sandwormToken },
      settings
    );
    this.engine.startResearch(ownerId, id, { sandwormToken });
    return { stage };
  }
}
