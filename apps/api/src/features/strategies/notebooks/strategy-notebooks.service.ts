import { Injectable } from "@nestjs/common";
import PQueue from "p-queue";
import { DataSource } from "typeorm";

import {
  SandwormError,
  type SandwormClient,
} from "@/infrastructure/sandworm/sandworm.client";

import { StrategyNotebook } from "../entities/strategy-notebook.entity";
import { findNotebookAt, type Notebook } from "./notebook-at";
import { versionOf } from "../lifecycle/versions";
import {
  FOLDER,
  type NotebookKind,
  notebookTitleOf,
  notebookVersionOf,
} from "./notebook.constants";

export type NotebookMaker = Pick<
  SandwormClient,
  "workspaceId" | "createNotebook"
>;

// The strategy a notebook is for, and the version of it that is current
type Named = { id: string; name: string; version?: number };

// Sandworm said no to the request itself, not to the person or the connection, as when the folder has been deleted there
const isRefusal = (error: unknown) =>
  error instanceof SandwormError && error.status === undefined;

// Each strategy's folder in Sandworm, holding its research notebook and each version's backtest and report. Each is made the first
// time it is needed, and none is forgotten when the strategy moves on to a new version.
@Injectable()
export class StrategyNotebooks {
  // Its own queue, apart from the strategy's: notebooks are opened from inside the work that queue runs, which would wait on itself
  private readonly queues = new Map<string, PQueue>();

  constructor(private readonly dataSource: DataSource) {}

  private get rows() {
    return this.dataSource.getRepository(StrategyNotebook);
  }

  /// The notebook of this kind for one version of the strategy; the folder and research are the same for every version
  async find(
    strategyId: string,
    kind: NotebookKind | typeof FOLDER,
    version?: number
  ) {
    const kept = notebookVersionOf(kind, versionOf({ version }));
    const row = await this.rows.findOneBy({ strategyId, kind, version: kept });
    return row ? findNotebookAt(row.url) : undefined;
  }

  async listRows(strategyId: string) {
    return this.rows.findBy({ strategyId });
  }

  /// The strategy's notebook of this kind, made if it has none
  open(sandworm: NotebookMaker, strategy: Named, kind: NotebookKind) {
    return this.queueInTurn(strategy.id, async () => {
      const kept = await this.find(strategy.id, kind, strategy.version);
      const title = notebookTitleOf(kind, versionOf(strategy));
      return kept ?? this.make(sandworm, strategy, kind, title);
    });
  }

  /// A new notebook that takes the kept one's place, so a run starts on an empty page. The old one stays in the folder.
  renew(sandworm: NotebookMaker, strategy: Named, kind: NotebookKind) {
    return this.queueInTurn(strategy.id, async () => {
      const old = await this.find(strategy.id, kind, strategy.version);
      const today = new Date().toISOString().slice(0, 10);
      const title = notebookTitleOf(kind, versionOf(strategy));
      const named = old ? `${title} · ${today}` : title;
      return this.make(sandworm, strategy, kind, named);
    });
  }

  private async make(
    sandworm: NotebookMaker,
    strategy: Named,
    kind: NotebookKind,
    title: string
  ): Promise<Notebook> {
    const folder = await this.find(strategy.id, FOLDER);
    if (folder) {
      try {
        return await this.nest(sandworm, strategy, folder, kind, title);
      } catch (error) {
        if (!isRefusal(error)) throw error;
        // Nothing is forgotten: a new folder is made below, and each version keeps the notebooks it had
      }
    }

    const workspaceId = await sandworm.workspaceId();
    const made = await sandworm.createNotebook(workspaceId, strategy.name);
    const fresh = await this.keep(strategy, FOLDER, made.url);
    return this.nest(sandworm, strategy, fresh, kind, title);
  }

  private async nest(
    sandworm: NotebookMaker,
    strategy: Named,
    folder: Notebook,
    kind: NotebookKind,
    title: string
  ) {
    const { workspaceId, id } = folder;
    const made = await sandworm.createNotebook(workspaceId, title, id);
    return this.keep(strategy, kind, made.url);
  }

  private async keep(strategy: Named, kind: string, url: string) {
    const notebook = findNotebookAt(url);
    if (!notebook)
      throw new SandwormError("Sandworm gave no link to the notebook it made");
    const version = notebookVersionOf(kind, versionOf(strategy));
    await this.rows.upsert({ strategyId: strategy.id, kind, version, url }, [
      "strategyId",
      "kind",
      "version",
    ]);
    return notebook;
  }

  // One at a time for each strategy, on p-queue as the strategy's own queue is: two asking at once would each make a folder
  private queueInTurn<T>(strategyId: string, work: () => Promise<T>) {
    const known = this.queues.get(strategyId);
    const queue = known ?? new PQueue({ concurrency: 1 });
    if (!known) this.queues.set(strategyId, queue);
    return queue.add(work);
  }
}
