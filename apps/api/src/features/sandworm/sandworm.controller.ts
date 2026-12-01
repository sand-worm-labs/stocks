import { All, Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { ForPeople } from '@/core/decorators/for-people.decorator';
import { ZodPipe } from '@/core/pipes/zod.pipe';
import { SandwormApi } from '@/features/auth/sandworm/sandworm-api.service';
import { SandwormError } from '@/infrastructure/sandworm/sandworm.client';

import { sandwormPathOf } from './sandworm-path';

const graphqlSchema = z.object({
  query: z.string().min(1).max(100_000),
  variables: z.record(z.string(), z.unknown()).optional(),
  operationName: z.string().optional(),
});

// Sandworm's whole API, for the person who is signed in: their own login there is what each call is made with, so what they can do here is
// what they can do in Sandworm, and no more. The answer is Sandworm's own, status and all.
@ApiTags('Sandworm')
@ForPeople()
@Controller('sandworm')
export class SandwormController {
  constructor(private readonly sandworm: SandwormApi) {}

  // GraphQL answers 200 with its errors inside, so that is passed on as it is
  @Post('graphql')
  @HttpCode(200)
  async graphql(
    @Body(new ZodPipe(graphqlSchema)) body: z.infer<typeof graphqlSchema>,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.pass('POST', '/graphql', body, request, reply);
  }

  // Every other call: `/sandworm/api/workspaces?x=1` is `/workspaces?x=1` on Sandworm
  @All('api/*')
  async call(@Body() body: unknown, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const path = sandwormPathOf(request.url);
    if (!path) throw new SandwormError('That is not a call Sandworm has', 400);
    return this.pass(request.method, path, body, request, reply);
  }

  private async pass(method: string, path: string, body: unknown, request: FastifyRequest, reply: FastifyReply) {
    const client = await this.sandworm.as(request, reply);
    const sent = await client.forward(method, path, hasBody(method) ? body : undefined);
    void reply.status(sent.status);
    return sent.body;
  }
}

const hasBody = (method: string) => method !== 'GET' && method !== 'HEAD' && method !== 'DELETE';
