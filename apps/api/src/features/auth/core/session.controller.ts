import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { markOnboarded } from "./onboarding-cookies";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";
import { ForTheApp } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";
import { AccountsService } from "@/features/accounts/accounts.service";
import { GasService } from "@/features/gas/gas.service";
import {
  SANDWORM_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
} from "./auth.constants";
import { DynamicTokenError } from "@/features/auth/dynamic/dynamic-token";
import {
  identify,
  ProviderUnavailableError,
} from "@/features/auth/dynamic/identity";
import { isSecureRequest } from "./request";
import { SandwormAccountError } from "@/features/auth/sandworm/sandworm-login";
import { readSession, signSession } from "./token";

import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";

const signInSchema = z.object({ token: z.string().min(1).max(8000) });

// These say what went wrong themselves; anything else is only "we couldn't sign you in"
const isExplained = (error: unknown) =>
  error instanceof SandwormAccountError ||
  error instanceof ProviderUnavailableError ||
  error instanceof DynamicTokenError;

@ApiTags("Sign-in")
@ForTheApp()
@Controller("auth")
export class SessionController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sandworm: SandwormSession,
    private readonly gas: GasService
  ) {}

  // Turns a sign-in done in the browser into a session on our side. The browser hands over the token Dynamic gave it; it is checked here
  // and never kept. The first time, the person's account is made. What is kept in the browser is our own cookie.
  @Post("session")
  @HttpCode(200)
  async signIn(
    @Body(new ZodPipe(signInSchema)) { token }: z.infer<typeof signInSchema>,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    const identity = await identify(token).catch((error: unknown) => {
      if (isExplained(error)) throw error;
      throw new UnauthorizedException("We couldn't sign you in");
    });
    // Asked before the account is made: only someone new is taken through onboarding
    const hasAccount = await this.accounts.exists(identity.id);
    await this.accounts.ensure(identity.id, identity.wallets, TRADE_CHAIN.id);
    this.gas.afterSignIn(identity.wallets);

    const session = await signSession(identity.id);
    void reply.header("Cache-Control", "no-store");
    void reply.setCookie(SESSION_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request.headers),
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    // Their login on Sandworm, kept for research done there as them. Without it a run that needs it asks them to connect Sandworm.
    if (identity.sandworm)
      await this.sandworm.keep(identity.id, identity.sandworm);
    // The cookie it was kept in before it was kept here
    void reply.clearCookie(SANDWORM_COOKIE, { path: "/" });

    if (hasAccount)
      markOnboarded(reply, identity.id, isSecureRequest(request.headers));
    return { ok: true, onboarded: hasAccount };
  }

  @Post("logout")
  @HttpCode(200)
  async signOut(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    // Signing out ends their login on Sandworm here too
    const userId = await readSession(request.cookies[SESSION_COOKIE]);
    if (userId) await this.sandworm.forget(userId);
    void reply.clearCookie(SESSION_COOKIE, { path: "/" });
    void reply.clearCookie(SANDWORM_COOKIE, { path: "/" });
    return { ok: true };
  }
}
