import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { z } from "zod";

import { Asking, type Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";

import { StrategyVersions } from "./strategy-versions.service";
import { Queued } from "@/features/strategies/queue/queued.interceptor";

const useSchema = z.object({ version: z.number().int().min(1) });

// A strategy's versions: one for each set of rules and stocks that was researched, each kept with its backtest, report and notebooks
@ApiTags("Strategies")
@ForPeople()
@Controller("strategies")
export class VersionsController {
  constructor(private readonly versions: StrategyVersions) {}

  // Every version, newest first, with what changed from the one before and what its backtest found
  @Get(":id/versions")
  list(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.versions.list(ownerId, id);
  }

  // Every backtest it has run, newest first, each kept with its report and its own notebook
  @Get(":id/backtests")
  listBacktests(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.versions.listBacktests(ownerId, id);
  }

  // One backtest whole, to read an earlier one as it was
  @Get(":id/backtests/:runId")
  readBacktest(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Param("runId", new ParseUUIDPipe()) runId: string
  ) {
    return this.versions.readBacktest(ownerId, id, runId);
  }

  // Every report, newest first: one for each backtest that finished, numbered as its backtest is
  @Get(":id/reports")
  listReports(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.versions.listReports(ownerId, id);
  }

  // One report whole, to read an earlier one as it was
  @Get(":id/reports/:runId")
  readReport(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Param("runId", new ParseUUIDPipe()) runId: string
  ) {
    return this.versions.readReport(ownerId, id, runId);
  }

  // Goes back (or forward) to a version that is kept, with its rules, stocks and results. Nothing is deleted.
  @Post(":id/versions/use")
  @HttpCode(200)
  @Queued()
  use(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(useSchema)) { version }: z.infer<typeof useSchema>
  ) {
    return this.versions.use(ownerId, id, version);
  }
}
