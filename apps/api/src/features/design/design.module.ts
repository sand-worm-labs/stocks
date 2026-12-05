import { Module } from "@nestjs/common";

import { AgentModule } from "@/features/agent/agent.module";
import { AuthModule } from "@/features/auth/auth.module";
import { CreditsModule } from "@/features/credits/credits.module";
import { MarketModule } from "@/features/market/market.module";
import { StrategiesModule } from "@/features/strategies/strategies.module";

import { DesignController } from "./design.controller";
import { DesignRuns } from "./design-runs.service";

// A new strategy designed by the person's AI while they watch: the steps it takes, streamed to the page and kept as its rules
@Module({
  imports: [
    AuthModule,
    StrategiesModule,
    MarketModule,
    AgentModule,
    CreditsModule,
  ],
  controllers: [DesignController],
  providers: [DesignRuns],
})
export class DesignModule {}
