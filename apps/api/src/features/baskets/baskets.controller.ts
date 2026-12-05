import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";

import {
  BasketInput,
  basketSchema,
  SuggestInput,
  suggestSchema,
} from "./basket.schema";
import { BasketsService } from "./baskets.service";
import { SuggestBasket } from "./suggest-basket.service";

@ApiTags("Baskets")
@ForPeople()
@Controller("baskets")
export class BasketsController {
  constructor(
    private readonly baskets: BasketsService,
    private readonly suggester: SuggestBasket
  ) {}

  @Get()
  list(@Asking() { ownerId }: Caller) {
    return this.baskets.list(ownerId);
  }

  /// Stocks chosen by the person's AI from their words, to look over before saving
  @Post("suggest")
  @HttpCode(200)
  suggest(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(suggestSchema)) asked: SuggestInput
  ) {
    return this.suggester.suggest(ownerId, asked);
  }

  @Get(":id")
  one(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.baskets.one(ownerId, id);
  }

  @Post()
  create(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(basketSchema)) basket: BasketInput
  ) {
    return this.baskets.create(ownerId, basket);
  }

  @Put(":id")
  replace(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(basketSchema)) basket: BasketInput
  ) {
    return this.baskets.replace(ownerId, id, basket);
  }

  @Delete(":id")
  remove(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.baskets.remove(ownerId, id);
  }
}
