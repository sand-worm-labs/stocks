import { Module } from '@nestjs/common';

import { AuthModule } from '@/features/auth/auth.module';
import { MarketModule } from '@/features/market/market.module';
import { StrategiesModule } from '@/features/strategies/strategies.module';

import { AgentController } from './agent.controller';
import { AgentThread } from './agent-thread.service';
import { ModelChat } from './model-chat.service';
import { AgentModelsController } from './models/agent-models.controller';
import { AgentModels } from './models/agent-models.service';

@Module({
  imports: [AuthModule, StrategiesModule, MarketModule],
  controllers: [AgentController, AgentModelsController],
  providers: [AgentThread, AgentModels, ModelChat],
})
export class AgentModule {}
