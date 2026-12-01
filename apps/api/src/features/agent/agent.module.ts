import { Module } from '@nestjs/common';

import { MARKET_FETCH } from '@/infrastructure/datasource/datasource.constants';
import { MarketModule } from '@/features/market/market.module';
import { StrategiesModule } from '@/features/strategies/strategies.module';

import { AgentController } from './agent.controller';
import { AgentThread } from './agent-thread.service';
import { AgentModelsController } from './models/agent-models.controller';
import { AgentModels } from './models/agent-models.service';

@Module({
  imports: [StrategiesModule, MarketModule],
  controllers: [AgentController, AgentModelsController],
  providers: [AgentThread, AgentModels, { provide: MARKET_FETCH, useValue: fetch }],
})
export class AgentModule {}
