import { Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";

import { settings } from "@/config/settings";
import { open, seal } from "@/features/auth/sandworm/sandworm-token";
import { AgentAppError } from "@/infrastructure/agent-app/agent-app";
import {
  createKey,
  deleteKey,
} from "@/infrastructure/openrouter/openrouter-keys";

import { FREE_CREDIT_USD, KEY_NAME_PREFIX } from "./credits.constants";
import { ModelKeyRow } from "./entities/model-key.entity";

// Each person's own key for their AI, made the first time they need it
@Injectable()
export class ModelKeys {
  private readonly log = new Logger(ModelKeys.name);

  constructor(private readonly dataSource: DataSource) {}

  private get keys() {
    return this.dataSource.getRepository(ModelKeyRow);
  }

  /// The key the person's AI is to run on. Nothing when keys aren't set up, and the agent app then uses what it has of its own. A key that
  /// can't be had is an AgentAppError, so it is never quietly run on a shared key instead.
  async keyFor(ownerId: string): Promise<string | undefined> {
    const managementKey = settings().openrouter.managementKey;
    if (!managementKey) return undefined;

    try {
      const kept = await this.keys.findOneBy({ userId: ownerId });
      if (kept) return await this.openKey(kept);
      return await this.make(managementKey, ownerId);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.log.warn(`No AI key for ${ownerId}: ${reason}`);
      throw new AgentAppError("Your AI key could not be set up");
    }
  }

  // A key that can't be opened is not replaced: a new one would give the free credit again and lose what they bought
  private async openKey({ sealed }: ModelKeyRow) {
    const key = await open<string>(sealed);
    if (!key) throw new Error("The kept key can't be opened with AUTH_SECRET");
    return key;
  }

  private async make(managementKey: string, ownerId: string) {
    const name = `${KEY_NAME_PREFIX}${ownerId}`;
    const made = await createKey(managementKey, {
      name,
      limitUsd: FREE_CREDIT_USD,
    });
    const sealed = await seal(made.key);

    // Two first messages at once each make a key. The one kept first wins, and the other is removed.
    await this.keys
      .createQueryBuilder()
      .insert()
      .values({ userId: ownerId, hash: made.hash, sealed })
      .orIgnore()
      .execute();
    const kept = await this.keys.findOneByOrFail({ userId: ownerId });
    if (kept.hash === made.hash) return made.key;

    await deleteKey(managementKey, made.hash).catch((error: unknown) => {
      this.log.warn(`A spare AI key was left behind: ${String(error)}`);
    });
    return this.openKey(kept);
  }
}
