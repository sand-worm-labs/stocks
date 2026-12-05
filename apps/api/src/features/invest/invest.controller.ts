import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";

import {
  confirmBasketSchema,
  CreateVaultRequest,
  createVaultSchema,
  deployBasketSchema,
  InvestRequest,
  investSchema,
  PlanFundRequest,
  planFundSchema,
  PlanVaultRequest,
  planVaultSchema,
  PublishFundRequest,
  publishFundSchema,
} from "./invest.schema";
import { InvestService } from "./invest.service";

@ApiTags("Invest")
@ForPeople()
@Controller("invest")
export class InvestController {
  constructor(private readonly invest: InvestService) {}

  @Get()
  list(@Asking() { ownerId }: Caller) {
    return this.invest.offers(ownerId);
  }

  @Get(":address")
  one(
    @Asking() { ownerId }: Caller,
    @Param("address") address: string,
    @Query("wallet") wallet?: string
  ) {
    const holder = /^0x[a-fA-F0-9]{40}$/.test(wallet ?? "")
      ? wallet
      : undefined;
    return this.invest.one(ownerId, address, holder);
  }

  /// The transactions to invest, collect shares, take waiting money back or leave. Nothing is sent from here.
  @Post(":address/plan")
  @HttpCode(200)
  plan(
    @Asking() { ownerId }: Caller,
    @Param("address") address: string,
    @Body(new ZodPipe(investSchema)) request: InvestRequest
  ) {
    return this.invest.plan(ownerId, address, request);
  }

  @Post("baskets/:id/plan")
  @HttpCode(200)
  planDeploy(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(deployBasketSchema)) { wallet }: { wallet: string }
  ) {
    return this.invest.planDeploy(ownerId, id, wallet);
  }

  @Post("baskets/:id/confirm")
  @HttpCode(200)
  confirmDeploy(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(confirmBasketSchema))
    { wallet, hash }: { wallet: string; hash: string }
  ) {
    return this.invest.confirmDeploy(ownerId, id, wallet, hash);
  }

  @Post("vaults/plan")
  @HttpCode(200)
  planNewVault(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(planVaultSchema)) request: PlanVaultRequest
  ) {
    return this.invest.planNewVault(ownerId, request);
  }

  @Post("vaults")
  createVault(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(createVaultSchema)) request: CreateVaultRequest
  ) {
    return this.invest.createVault(ownerId, request);
  }

  @Post("funds/plan")
  @HttpCode(200)
  planPublish(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(planFundSchema)) request: PlanFundRequest
  ) {
    return this.invest.planPublish(ownerId, request);
  }

  @Post("funds")
  publish(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(publishFundSchema)) request: PublishFundRequest
  ) {
    return this.invest.publish(ownerId, request);
  }
}
