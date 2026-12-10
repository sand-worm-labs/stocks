import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { DataSource } from "typeorm";

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { findNotebookAt } from "@/features/strategies/notebooks/notebook-at";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";

import { versionOf } from "@/features/strategies/lifecycle/versions";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { AgentNotebooks } from "./agent-notebooks.service";
import { listSources, writeSourcesCell } from "./conversation/sources-of";
import { findResearchNotebook } from "./conversation/research-notebook";
import { AgentMessageRow } from "./entities/agent-message.entity";
import type { AgentBlock } from "./types/agent-message.types";

const CELL_TITLE = "Saved from the chat";
const SAID = "Added an answer to the research notebook";

// The name an added note has in its strategy's chat, which is how the same words are known to be in already
const toMilestoneId = (note: string) =>
  `research-note:${createHash("sha256").update(note).digest("hex")}`;

// Answers from the chat that the person chose to keep, each a cell of the strategy's research notebook
@Injectable()
export class ResearchNotes {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly sandworm: SandwormApi,
    private readonly notebooks: StrategyNotebooks,
    private readonly agentNotebooks: AgentNotebooks
  ) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  /// Puts the words, links and all, into the strategy's research notebook, making one when it has none. The chat then says so,
  /// which is also how the notebook is found again. The same words are not put into the same notebook twice.
  async add(ownerId: string, strategyId: string, note: string) {
    const record = await this.engine.steps.getOwned(ownerId, strategyId);
    const current = await this.agentNotebooks.findResearchUrl(
      strategyId,
      record
    );
    const milestone = toMilestoneId(note);
    const saved = await this.messages.findOneBy({ strategyId, milestone });
    const savedUrl = saved && findResearchNotebook(saved.blocks);
    if (savedUrl && savedUrl === current)
      return { notebookUrl: savedUrl, isAlreadyAdded: true };

    const sandworm = await this.sandworm.as(ownerId);
    const found = current ? findNotebookAt(current) : undefined;
    const notebook =
      found ?? (await this.notebooks.open(sandworm, record, "research"));
    const cell = {
      type: "markdown" as const,
      title: CELL_TITLE,
      content: note,
    };
    await sandworm.addCells(notebook.workspaceId, notebook.id, [cell]);
    this.agentNotebooks.publishWritten(ownerId, strategyId, notebook.url);
    await this.keepSources(sandworm, record, note);
    const notebookUrl = notebook.url;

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

  // Every page the note cites also goes into the Sources notebook, which no version owns, so a change of rules never takes a source away
  private async keepSources(
    sandworm: Awaited<ReturnType<SandwormApi["as"]>>,
    record: StrategyRecord,
    note: string
  ) {
    const sources = listSources(note);
    if (!sources.length) return;
    const notebook = await this.notebooks.open(sandworm, record, "sources");
    const today = new Date().toISOString().slice(0, 10);
    const cell = writeSourcesCell(sources, versionOf(record), today);
    await sandworm.addCells(notebook.workspaceId, notebook.id, [cell]);
    this.agentNotebooks.publishWritten(record.ownerId, record.id, notebook.url);
  }
}
