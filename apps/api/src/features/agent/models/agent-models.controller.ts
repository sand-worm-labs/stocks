import { Controller, Get, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { ForPeople } from '@/core/decorators/for-people.decorator';
import { SandwormSession } from '@/features/auth/sandworm/sandworm-session.service';

import { AgentModels } from './agent-models.service';

// The models a person can pick for the chat. Which one they picked is kept in their browser until the chat is run on a model.
@ApiTags('Agent')
@ForPeople()
@Controller('agent/models')
export class AgentModelsController {
  constructor(
    private readonly models: AgentModels,
    private readonly sandworm: SandwormSession,
  ) {}

  @Get()
  async list(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const sandwormToken = await this.sandworm.tokenOf(request, reply);
    return this.models.list(sandwormToken);
  }
}
