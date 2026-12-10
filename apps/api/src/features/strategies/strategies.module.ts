import { Module } from "@nestjs/common";

import { AuthModule } from "@/features/auth/auth.module";
import { MarketModule } from "@/features/market/market.module";
import { SandwormModule } from "@/features/sandworm/sandworm.module";

import { ActivityController } from "@/features/activity/activity.controller";
import { StrategiesController } from "./strategies.controller";
import { StrategiesService } from "./strategies.service";
import { StrategyNotebooks } from "./notebooks/strategy-notebooks.service";
import { StrategyQueue } from "./queue/strategy-queue.service";
import { ResearchChatLogService } from "./research-chat-log.service";
import { StrategyEngine } from "./strategy-engine.service";
import { StrategyStoreController } from "./strategy-store.controller";
import { StrategyVersions } from "./versions/strategy-versions.service";
import { VersionsController } from "./versions/versions.controller";

@Module({
  imports: [AuthModule, MarketModule, SandwormModule],
  controllers: [
    StrategiesController,
    StrategyStoreController,
    VersionsController,
    ActivityController,
  ],
  providers: [
    StrategiesService,
    StrategyEngine,
    ResearchChatLogService,
    StrategyNotebooks,
    StrategyVersions,
    StrategyQueue,
  ],
  exports: [StrategyEngine, StrategyNotebooks, StrategyQueue],
})
export class StrategiesModule {}
