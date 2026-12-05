import { Controller, Get, Logger, Query, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";

import { settings } from "@/config/settings";
import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { isSecureRequest } from "@/features/auth/core/request";

import {
  CONNECT_COOKIE,
  CONNECT_MINUTES,
  finishConnect,
  toSafeReturnPath,
  startConnect,
} from "./sandworm-connect";
import { SandwormSession } from "./sandworm-session.service";

// "Connect Sandworm": sends the person to Sandworm to say yes, and keeps the login it gives back. Browser pages, so each answers with a redirect.
@ApiTags("Sign-in")
@ForPeople()
@Controller("auth/sandworm")
export class SandwormConnectController {
  private readonly logger = new Logger(SandwormConnectController.name);

  constructor(private readonly session: SandwormSession) {}

  @Get("connect")
  async connect(
    @Asking() { ownerId }: Caller,
    @Query("returnTo") returnTo: string | undefined,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply
  ) {
    const { url, sealed } = await startConnect(ownerId, returnTo);
    void reply.setCookie(CONNECT_COOKIE, sealed, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request.headers),
      path: "/",
      maxAge: CONNECT_MINUTES * 60,
    });
    return reply.redirect(url, 302);
  }

  // Where Sandworm sends them back to. Whatever goes wrong, they land back on the page they left, told by `?sandworm=`, not on an error.
  @Get("callback")
  async handleCallback(
    @Asking() { ownerId }: Caller,
    @Query() query: { code?: string; state?: string; error?: string },
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply
  ) {
    void reply.clearCookie(CONNECT_COOKIE, { path: "/" });
    const sealed = request.cookies[CONNECT_COOKIE];
    const redirectBack = (path: string, outcome: string) =>
      reply.redirect(
        `${settings().appUrl ?? ""}${path}${path.includes("?") ? "&" : "?"}sandworm=${outcome}`,
        302
      );

    if (query.error || !query.code || !query.state)
      return redirectBack("/", query.error ? "declined" : "failed");
    try {
      const { login, returnTo } = await finishConnect(
        { code: query.code, state: query.state },
        sealed,
        ownerId
      );
      await this.session.keep(ownerId, login);
      return redirectBack(toSafeReturnPath(returnTo), "connected");
    } catch (error) {
      this.logger.warn(
        `Connecting Sandworm failed for user=${ownerId}: ${error instanceof Error ? error.message : "unknown"}`
      );
      return redirectBack("/", "failed");
    }
  }
}
