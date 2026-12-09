import { Module } from "@nestjs/common";

import { AccountsModule } from "@/features/accounts/accounts.module";
import { GasModule } from "@/features/gas/gas.module";

import { AgentApprovalController } from "@/features/auth/mcp-oauth/agent-approval.controller";
import { AgentSignInController } from "@/features/auth/mcp-oauth/agent-sign-in.controller";
import { ChatTicketController } from "@/features/chat/chat-ticket.controller";
import { SandwormConnectController } from "@/features/auth/sandworm/sandworm-connect.controller";
import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { SessionController } from "@/features/auth/core/session.controller";

@Module({
  imports: [AccountsModule, GasModule],
  controllers: [
    SessionController,
    SandwormConnectController,
    AgentSignInController,
    AgentApprovalController,
    ChatTicketController,
  ],
  providers: [SandwormSession, SandwormApi],
  exports: [SandwormSession, SandwormApi],
})
export class AuthModule {}
