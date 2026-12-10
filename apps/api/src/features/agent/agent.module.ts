import { Module } from "@nestjs/common";

import { AuthModule } from "@/features/auth/auth.module";
import { CreditsModule } from "@/features/credits/credits.module";
import { MarketModule } from "@/features/market/market.module";
import { SandwormModule } from "@/features/sandworm/sandworm.module";
import { StrategiesModule } from "@/features/strategies/strategies.module";

import { AgentController } from "./agent.controller";
import { AgentNotebooks } from "./agent-notebooks.service";
import { AgentThread } from "./agent-thread.service";
import { ModelChat } from "./model-chat.service";
import { AgentQuestions } from "./questions/agent-questions.service";
import { ResearchNotes } from "./research-notes.service";

@Module({
  imports: [
    AuthModule,
    StrategiesModule,
    MarketModule,
    CreditsModule,
    SandwormModule,
  ],
  controllers: [AgentController],
  providers: [
    AgentThread,
    ModelChat,
    AgentQuestions,
    ResearchNotes,
    AgentNotebooks,
  ],
  exports: [AgentThread],
})
export class AgentModule {}
