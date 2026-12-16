import {
  All,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";
import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

import { NotebookPublisher } from "./notebook/notebook-publisher.service";
import { NotebookViewService } from "./notebook/notebook-view.service";
import { toSandwormPath } from "./sandworm-path";

const idSchema = z.string().uuid();

const graphqlSchema = z.object({
  query: z.string().min(1).max(100_000),
  variables: z.record(z.string(), z.unknown()).optional(),
  operationName: z.string().optional(),
});

// Sandworm's whole API, for the person who is signed in: their own login there is what each call is made with, so what they can do here is
// what they can do in Sandworm, and no more. The answer is Sandworm's own, status and all.
@ApiTags("Sandworm")
@ForPeople()
@Controller("sandworm")
export class SandwormController {
  constructor(
    private readonly sandworm: SandwormApi,
    private readonly notebooks: NotebookViewService,
    private readonly publisher: NotebookPublisher
  ) {}

  // A research notebook's cells and what they put out, for the app to draw while the research goes on
  @Get("notebooks/:workspaceId/:documentId/view")
  view(
    @Asking() { ownerId }: Caller,
    @Param("workspaceId", new ZodPipe(idSchema)) workspaceId: string,
    @Param("documentId", new ZodPipe(idSchema)) documentId: string
  ) {
    return this.notebooks.readView(ownerId, { workspaceId, documentId });
  }

  // The notebook's link for anyone to open without a Sandworm login: it is published unlisted, from here, as the person who owns it, and the
  // link kept, so it still opens once their login has run out
  @Post("notebooks/:workspaceId/:documentId/public")
  @HttpCode(200)
  async publish(
    @Asking() { ownerId }: Caller,
    @Param("workspaceId", new ZodPipe(idSchema)) workspaceId: string,
    @Param("documentId", new ZodPipe(idSchema)) documentId: string
  ) {
    const notebook = { workspaceId, documentId };
    const url = await this.publisher.findLink(ownerId, notebook);
    return { url };
  }

  // For the Stocks MCP server: how to open Sandworm's own MCP server as this person, so an agent has every Sandworm tool beside the Stocks ones
  // with no second sign-in
  @Get("mcp-access")
  getMcpAccess(@Asking() { ownerId }: Caller) {
    return this.sandworm.getMcpAccess(ownerId);
  }

  // GraphQL answers 200 with its errors inside, so that is passed on as it is
  @Post("graphql")
  @HttpCode(200)
  async forwardGraphql(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(graphqlSchema)) body: z.infer<typeof graphqlSchema>,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    return this.pass("POST", "/graphql", body, ownerId, reply);
  }

  // Every other call: `/sandworm/api/workspaces?x=1` is `/workspaces?x=1` on Sandworm
  @All("api/*")
  async call(
    @Asking() { ownerId }: Caller,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    const path = toSandwormPath(request.url);
    if (!path) throw new SandwormError("That is not a call Sandworm has", 400);
    return this.pass(request.method, path, body, ownerId, reply);
  }

  private async pass(
    method: string,
    path: string,
    body: unknown,
    ownerId: string,
    reply: FastifyReply
  ) {
    const client = await this.sandworm.as(ownerId);
    const sent = await client.forward(
      method,
      path,
      hasBody(method) ? body : undefined
    );
    void reply.status(sent.status);
    return sent.body;
  }
}

const hasBody = (method: string) =>
  method !== "GET" && method !== "HEAD" && method !== "DELETE";
