import { DataSource } from "typeorm";

import { Profile } from "@/features/accounts/entities/profile.entity";
import { Activity } from "@/features/activity/entities/activity.entity";
import { Strategy } from "@/features/strategies/entities/strategy.entity";

// Everything a test keeps belongs to a person or a strategy and goes with them. Activity goes first, as it points at the ledger.
export async function emptyTables(dataSource: DataSource) {
  await dataSource.getRepository(Activity).deleteAll();
  await dataSource.getRepository(Strategy).deleteAll();
  await dataSource.getRepository(Profile).deleteAll();
}
