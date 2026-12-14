import { StoreConflict } from "@/features/strategies/lifecycle/store-conflict";
import type {
  StrategyRecord,
  StrategyStore,
} from "@/features/strategies/types/strategy-record";

// Strategies kept in memory, with the same rules about revisions as the database, for testing what uses a store
export class MemoryStore implements StrategyStore {
  private readonly records = new Map<string, StrategyRecord>();
  // Each strategy as it last stood with a finished backtest, which is what an unfinished one is let go in favour of
  private readonly finished = new Map<string, StrategyRecord>();

  // When each finished backtest started, by strategy: a run is known by that
  private readonly runs = new Map<string, Set<string>>();

  // Takes the file path the file store took, so a test written for it reads the same
  constructor(_path?: string) {}

  async list(ownerId: string) {
    return [...this.records.values()]
      .filter(record => record.ownerId === ownerId && !record.deletedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listRemoved(ownerId: string) {
    return [...this.records.values()]
      .filter(record => record.ownerId === ownerId && record.deletedAt)
      .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));
  }

  async removedBefore(cutoff: Date) {
    return [...this.records.values()]
      .filter(
        record =>
          record.deletedAt && Date.parse(record.deletedAt) < cutoff.getTime()
      )
      .map(({ id, ownerId }) => ({ id, ownerId }));
  }

  async purge(id: string) {
    this.records.delete(id);
  }

  async get(id: string) {
    const record = this.records.get(id);
    return record && structuredClone(record);
  }

  async dropUnfinishedRun(id: string, startedAt: string) {
    const current = this.records.get(id);
    const earlier = this.finished.get(id);
    if (!current || current.research?.startedAt !== startedAt) return false;
    if (!earlier?.research || earlier.version !== current.version) return false;
    this.records.set(id, {
      ...current,
      research: structuredClone(earlier.research),
    });
    return true;
  }

  async countFinishedRuns(id: string) {
    return this.runs.get(id)?.size ?? 0;
  }

  async save(record: StrategyRecord) {
    const current = this.records.get(record.id);
    if (current && record.revision !== current.revision)
      throw new StoreConflict();

    const revision = (current?.revision ?? 0) + 1;
    this.records.set(record.id, structuredClone({ ...record, revision }));
    if (record.stage === "ready" && record.research) {
      this.finished.set(record.id, structuredClone(record));
      const started = this.runs.get(record.id) ?? new Set<string>();
      this.runs.set(record.id, started.add(record.research.startedAt));
    }
    return revision;
  }
}
