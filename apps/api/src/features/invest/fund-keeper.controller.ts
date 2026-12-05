import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { Public } from "@/core/guards/service-key.guard";

import { InvestService } from "./invest.service";

// The funds' contract addresses, which are public on the chain anyway, for the worker that trades them
@ApiTags("Invest")
@Public()
@Controller("invest/funds")
export class FundKeeperController {
  constructor(private readonly invest: InvestService) {}

  @Get("addresses")
  addresses() {
    return this.invest.fundAddresses();
  }
}
