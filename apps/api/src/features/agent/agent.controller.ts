import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Asking, Caller } from '@/core/decorators/asking.decorator';
import { ForPeople } from '@/core/decorators/for-people.decorator';
import { ZodPipe } from '@/core/pipes/zod.pipe';

import { AgentThread } from './agent-thread.service';

export const MESSAGE_MAX_LENGTH = 1000;

const sayingSchema = z.object({ text: z.string().trim().min(1).max(MESSAGE_MAX_LENGTH) });
const decisionSchema = z.object({ decision: z.enum(['confirm', 'cancel']) });
// What an agent from outside did, and when its work began, which is what makes its steps one message
const tellingSchema = z.object({
  session: z.string().datetime(),
  tool: z.string().trim().min(1).max(100),
  kind: z.enum(['read', 'write', 'destructive']),
  text: z.string().trim().min(1).max(600),
  isError: z.boolean(),
  request: z.string().trim().min(1).max(4000).optional(),
  client: z.string().trim().min(1).max(100).optional(),
});
// What the person asked an agent, in their words, and its closing reply. The reply is long, as it is written by a model.
const replySchema = z.object({
  request: z.string().trim().min(1).max(4000).optional(),
  message: z.string().trim().min(1).max(20_000),
  session: z.string().datetime().optional(),
});

// The conversation with the agent about one strategy. It belongs to the strategy and to the person who made it, so it is the same wherever
// they open it, and nobody else can read or add to it.
@ApiTags('Agent')
@ForPeople()
@Controller('strategies/:id/agent')
export class AgentController {
  constructor(private readonly thread: AgentThread) {}

  @Get()
  open(@Asking() { ownerId }: Caller, @Param('id') id: string) {
    return this.thread.open(ownerId, id);
  }

  @Post('messages')
  @HttpCode(200)
  say(@Asking() { ownerId }: Caller, @Param('id') id: string, @Body(new ZodPipe(sayingSchema)) saying: z.infer<typeof sayingSchema>) {
    return this.thread.say(ownerId, id, saying.text);
  }

  // What an agent from outside (Claude, through the Stocks MCP) did on the strategy, told as it goes so the person can read it here
  @Post('log')
  @HttpCode(200)
  async tell(@Asking() { ownerId }: Caller, @Param('id') id: string, @Body(new ZodPipe(tellingSchema)) body: z.infer<typeof tellingSchema>) {
    const { session, ...told } = body;
    await this.thread.tell(ownerId, id, session, told);
    return { ok: true };
  }

  // What the person asked an agent and its closing reply, so the whole conversation can be read here
  @Post('reply')
  @HttpCode(200)
  async keepReply(@Asking() { ownerId }: Caller, @Param('id') id: string, @Body(new ZodPipe(replySchema)) body: z.infer<typeof replySchema>) {
    await this.thread.keepReply(ownerId, id, body);
    return { ok: true };
  }

  // Confirms or cancels a step the agent proposed in one of its messages
  @Post('messages/:messageId')
  @HttpCode(200)
  decide(
    @Asking() { ownerId }: Caller,
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Body(new ZodPipe(decisionSchema)) body: z.infer<typeof decisionSchema>,
  ) {
    return this.thread.decide(ownerId, id, messageId, body.decision);
  }
}
