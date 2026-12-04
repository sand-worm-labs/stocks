import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { DataSource } from "typeorm";

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import type { ResearchRun } from "@/features/strategies/types/strategy-record";
import type { SandwormClient } from "@/infrastructure/sandworm/sandworm.client";

import { researchNotebookOf } from "./conversation/research-notebook";
import { AgentMessageRow } from "./entities/agent-message.entity";
import type { AgentBlock } from "./types/agent-message.types";

const NOTEBOOK_PATH =
  /\/workspace\/([0-9a-f-]{36})\/documents\/([0-9a-f-]{36})/i;
const CELL_TITLE = "Saved from the chat";
const SAID = "Added an answer to the research notebook";

// The name an added note has in its strategy's chat, which is how the same words are known to be in already
const milestoneOf = (note: string) =>
  `research-note:${createHash("sha256").update(note).digest("hex")}`;

// Answers from the chat that the person chose to keep, each a cell of the strategy's research notebook
@Injectable()
export class ResearchNotes {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly sandworm: SandwormApi
  ) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  /// Puts the words, links and all, into the strategy's latest research notebook, making one when it has none. The chat then says so,
  /// which is also how the notebook is found again. The same words are not put into the same notebook twice.
  async add(ownerId: string, strategyId: string, note: string) {
    const record = await this.engine.steps.owned(ownerId, strategyId);
    const current = await this.notebookOf(strategyId, record.research);
    const milestone = milestoneOf(note);
    const saved = await this.messages.findOneBy({ strategyId, milestone });
    const savedUrl = saved && researchNotebookOf(saved.blocks);
    if (savedUrl && savedUrl === current)
      return { notebookUrl: savedUrl, isAlreadyAdded: true };

    const sandworm = await this.sandworm.as(ownerId);
    const title = `${record.name} · Research`;
    const notebookUrl = await this.addCell(sandworm, current, title, note);

    const blocks: AgentBlock[] = [
      {
        type: "tool-run",
        notebookUrl,
        steps: [
          {
            tool: "add_to_research",
            kind: "write",
            text: SAID,
            isError: false,
          },
        ],
      },
    ];
    const row =
      saved ??
      this.messages.create({
        strategyId,
        ownerId,
        author: "agent",
        milestone,
        createdAt: new Date(),
      });
    row.blocks = blocks;
    await this.messages.save(row);
    return { notebookUrl, isAlreadyAdded: false };
  }

  private async notebookOf(strategyId: string, backtest?: ResearchRun) {
    const rows = await this.messages.find({
      where: { strategyId, author: "agent" },
      order: { createdAt: "ASC", id: "ASC" },
    });
    const blocks = rows.flatMap(row => row.blocks);
    return researchNotebookOf(blocks, backtest);
  }

  // The cell is added to the notebook there is, or to a new one. Says where that is.
  private async addCell(
    sandworm: SandwormClient,
    notebookUrl: string | undefined,
    title: string,
    content: string
  ) {
    const cell = { type: "markdown" as const, title: CELL_TITLE, content };
    const [, workspaceId, documentId] =
      NOTEBOOK_PATH.exec(notebookUrl ?? "") ?? [];
    if (notebookUrl && workspaceId && documentId) {
      await sandworm.addCells(workspaceId, documentId, [cell]);
      return notebookUrl;
    }

    const ownWorkspaceId = await sandworm.workspaceId();
    const made = await sandworm.createNotebook(ownWorkspaceId, title);
    await sandworm.addCells(ownWorkspaceId, made.id, [cell]);
    return made.url;
  }
}
