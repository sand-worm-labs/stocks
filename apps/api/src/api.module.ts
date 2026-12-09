import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { ServiceKeyGuard } from "@/core/guards/service-key.guard";
import { AccountsModule } from "@/features/accounts/accounts.module";
import { AgentModule } from "@/features/agent/agent.module";
import { BasketsModule } from "@/features/baskets/baskets.module";
import { DesignModule } from "@/features/design/design.module";
import { AuthModule } from "@/features/auth/auth.module";
import { GasModule } from "@/features/gas/gas.module";
import { HealthModule } from "@/features/health/health.module";
import { InvestModule } from "@/features/invest/invest.module";
import { MarketModule } from "@/features/market/market.module";
import { SandwormModule } from "@/features/sandworm/sandworm.module";
import { StrategiesModule } from "@/features/strategies/strategies.module";

// Every feature of the API. A feature has its own folder under features/ (module, controller, service, entities, tests).
@Module({
  imports: [
    HealthModule,
    AccountsModule,
    GasModule,
    AuthModule,
    StrategiesModule,
    AgentModule,
    DesignModule,
    MarketModule,
    SandwormModule,
    BasketsModule,
    InvestModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ServiceKeyGuard }],
})
export class ApiModule {}
