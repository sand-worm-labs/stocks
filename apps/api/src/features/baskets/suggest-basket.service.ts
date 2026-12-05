import { Injectable, Logger } from "@nestjs/common";

import { settings } from "@/config/settings";
import { issueAppAgentToken } from "@/features/auth/mcp-oauth/oauth";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { ModelKeys } from "@/features/credits/model-keys.service";
import { DEFAULT_DESIGN_MODEL } from "@/features/design/design.constants";
import { isBuyable } from "@/features/market/stock";
import { StocksService } from "@/features/market/stocks.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { askAgentBasket } from "@/infrastructure/agent-app/agent-basket";

import { tidyDraft } from "./basket-draft";
import type { SuggestInput } from "./basket.schema";

const PICK_YOURSELF = "You can still pick the stocks yourself";

// A basket chosen by the person's AI from their words. Nothing is saved: they look at it and change it first.
@Injectable()
export class SuggestBasket {
  private readonly log = new Logger(SuggestBasket.name);

  constructor(
    private readonly sandworm: SandwormSession,
    private readonly stocks: StocksService,
    private readonly modelKeys: ModelKeys
  ) {}

  async suggest(ownerId: string, { request, model, current }: SuggestInput) {
    const agentUrl = settings().agentApp.url;
    if (!agentUrl)
      throw new StrategyError(
        `The agent isn't connected. ${PICK_YOURSELF}`,
        503
      );
    const sandwormToken = await this.sandworm
      .tokenOf(ownerId)
      .catch(() => undefined);
    // The web app takes a 401 with these words as its cue to sign the person in to Sandworm
    if (!sandwormToken)
      throw new StrategyError("Connect Sandworm to ask the agent", 401);

    const modelKey = await this.modelKeys
      .keyFor(ownerId)
      .catch(() => this.refuse());
    const token = await issueAppAgentToken(ownerId);
    const ask = {
      token,
      sandwormToken,
      modelKey,
      request,
      model: model || DEFAULT_DESIGN_MODEL,
      current,
    };
    const answer = await askAgentBasket(agentUrl, ask).catch(
      (error: unknown) => {
        this.log.warn(error instanceof Error ? error.message : String(error));
        return this.refuse();
      }
    );

    const market = await this.stocks.source.getStocks();
    return tidyDraft(answer, market.filter(isBuyable));
  }

  private refuse(): never {
    throw new StrategyError(
      `The agent couldn't do that just now. ${PICK_YOURSELF}`,
      503
    );
  }
}
