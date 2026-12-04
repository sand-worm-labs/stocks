import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { streamLines } from "@/common/ndjson";
import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";

import { DesignRuns } from "./design-runs.service";

// The model the person chose in the chat, as OpenRouter writes it. Without one, OpenRouter picks.
const designSchema = z.object({ model: z.string().trim().max(120).optional() });

// A strategy being designed by the person's AI, watched as it happens
@ApiTags("Strategies")
@ForPeople()
@Controller("strategies/:id/design")
export class DesignController {
  constructor(private readonly runs: DesignRuns) {}

  /// The stop button: the AI's part ends here, and the design is finished from the idea
  @Post("stop")
  @HttpCode(200)
  stop(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.runs.stop(ownerId, id);
  }

  /// Starts the design, or joins the one going on, and streams each step as it is made, one JSON object a line, from the first
  @Post()
  @HttpCode(200)
  async follow(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(designSchema)) { model }: z.infer<typeof designSchema>,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply
  ) {
    const feed = await this.runs.follow(ownerId, id, model || undefined);
    // The design goes on when the page goes away; only this reader stops
    const left = new AbortController();
    request.raw.on("close", () => left.abort());
    return streamLines(reply, feed.read(left.signal));
  }
}
