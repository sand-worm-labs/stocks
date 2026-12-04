import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { notebookAt } from "@/features/strategies/notebooks/notebook-at";
import type { NotebookKind } from "@/features/strategies/notebooks/notebook.constants";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import type { ResearchRun } from "@/features/strategies/types/strategy-record";

import { researchNotebookOf } from "./conversation/research-notebook";
import { AgentMessageRow } from "./entities/agent-message.entity";

// Which notebook an agent works in. A strategy from before it had a folder keeps the notebooks it already has.
@Injectable()
export class AgentNotebooks {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly sandworm: SandwormApi,
    private readonly notebooks: StrategyNotebooks
  ) {}

  /// The research notebook the strategy has, or nothing when it has none yet
  async researchUrl(strategyId: string, backtest?: ResearchRun) {
    const kept = await this.notebooks.urls(strategyId);
    const research = kept.find(({ kind }) => kind === "research");
    if (research) return research.url;

    const rows = await this.dataSource.getRepository(AgentMessageRow).find({
      where: { strategyId, author: "agent" },
      order: { createdAt: "ASC", id: "ASC" },
    });
    const blocks = rows.flatMap(row => row.blocks);
    // The folder and its other notebooks are linked from the chat too, and none of them is the research
    const others = kept.map(({ url }) => url);
    return researchNotebookOf(blocks, backtest, others);
  }

  /// The strategy's notebook of this kind, made in its folder if it has none
  async open(ownerId: string, strategyId: string, kind: NotebookKind) {
    const record = await this.engine.steps.owned(ownerId, strategyId);
    const current = await this.currentUrl(strategyId, kind, record.research);
    const found = current ? notebookAt(current) : undefined;
    if (found) return answerOf(found);

    const sandworm = await this.sandworm.as(ownerId);
    const made = await this.notebooks.open(sandworm, record, kind);
    return answerOf(made);
  }

  private async currentUrl(
    strategyId: string,
    kind: NotebookKind,
    backtest?: ResearchRun
  ) {
    if (kind === "research") return this.researchUrl(strategyId, backtest);
    const kept = await this.notebooks.find(strategyId, kind);
    if (kept) return kept.url;
    return kind === "backtest" ? backtest?.result?.notebook.url : undefined;
  }
}

// Named as the Sandworm tools ask for them
const answerOf = ({
  url,
  workspaceId,
  id,
}: NonNullable<ReturnType<typeof notebookAt>>) => ({
  notebookUrl: url,
  notebookId: id,
  workspaceId,
});
