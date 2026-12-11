import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { z } from "zod";

import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";

import { GasService } from "./gas.service";

const topUpSchema = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  // Dynamic's full token as it is now, which lists the wallets it vouches for, new ones included. It grows with each one, so it is allowed room.
  token: z.string().max(30_000).optional(),
});

@ApiTags("Wallet")
@ForPeople()
@Controller("wallet")
export class GasController {
  constructor(private readonly gas: GasService) {}

  // Gives the person's wallet the ETH it needs for the transactions it signs, when they ask and it has too little
  @Post("gas")
  @HttpCode(200)
  topUp(
    @Asking() { ownerId }: Caller,
    @Body(new ZodPipe(topUpSchema))
    { address, token }: z.infer<typeof topUpSchema>
  ) {
    return this.gas.ensure(ownerId, address, token);
  }
}
