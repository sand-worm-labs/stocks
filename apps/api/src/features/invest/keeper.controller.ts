import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { Public } from "@/core/guards/service-key.guard";

import { InvestService } from "./invest.service";

// The funds' and vaults' contract addresses, which are public on the chain anyway, for the worker that trades them. Whose they are is not said.
@ApiTags("Invest")
@Public()
@Controller("invest")
export class KeeperController {
  constructor(private readonly invest: InvestService) {}

  @Get("funds/addresses")
  funds() {
    return this.invest.fundAddresses();
  }

  @Get("vaults/addresses")
  vaults() {
    return this.invest.vaultAddresses();
  }
}
