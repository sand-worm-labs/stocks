import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { ForPeople } from '@/core/decorators/for-people.decorator';

import { AgentModels } from './agent-models.service';

// The models a person can pick for the chat. Which one they picked is kept in their browser until the chat is run on a model.
@ApiTags('Agent')
@ForPeople()
@Controller('agent/models')
export class AgentModelsController {
  constructor(private readonly models: AgentModels) {}

  @Get()
  list() {
    return this.models.list();
  }
}
