import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

import { SandwormLoginRow } from "./sandworm-login.entity";
import { type SandwormLogin, refreshSandwormLogin } from "./sandworm-login";
import {
  openSandwormLogin,
  sealSandwormLogin,
  isTokenUsable,
} from "./sandworm-token";

// The person's login on Sandworm, kept here (sealed) so research and their chat can be done there as them, and renewed when it runs out
@Injectable()
export class SandwormSession {
  constructor(private readonly dataSource: DataSource) {}

  async keep(userId: string, login: SandwormLogin) {
    const sealed = await sealSandwormLogin(login);
    await this.dataSource
      .getRepository(SandwormLoginRow)
      .upsert({ userId, sealed, updatedAt: new Date() }, ["userId"]);
  }

  async forget(userId: string) {
    await this.dataSource.getRepository(SandwormLoginRow).delete({ userId });
  }

  /// Their access token, renewed if it has run out, or nothing when they have to connect Sandworm again. Sandworm replaces the refresh token
  /// each time it is used, so two renewals at once would spend the same one twice and the second would fail, signing them out: the row is
  /// locked while it is renewed, so the second waits and finds the new pair already there.
  async tokenOf(userId: string) {
    return this.dataSource.transaction(async tx => {
      const row = await tx
        .getRepository(SandwormLoginRow)
        .findOne({ where: { userId }, lock: { mode: "pessimistic_write" } });
      const login = await openSandwormLogin(row?.sealed);
      if (!login) return undefined;
      if (isTokenUsable(login.access)) return login.access?.value;
      if (!login.refresh || !isTokenUsable(login.refresh)) return undefined;

      const renewed = await refreshSandwormLogin(login.refresh.value);
      if (!renewed?.access) return undefined;
      const next = {
        access: renewed.access,
        refresh: renewed.refresh ?? login.refresh,
      };
      const sealed = await sealSandwormLogin(next);
      await tx.getRepository(SandwormLoginRow).update({ userId }, { sealed });
      return renewed.access.value;
    });
  }
}
