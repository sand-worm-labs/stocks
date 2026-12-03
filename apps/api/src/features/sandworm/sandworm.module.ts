import { Module } from "@nestjs/common";

import { AuthModule } from "@/features/auth/auth.module";

import { NotebookViewService } from "./notebook/notebook-view.service";
import { SandwormController } from "./sandworm.controller";

@Module({
  imports: [AuthModule],
  controllers: [SandwormController],
  providers: [NotebookViewService],
})
export class SandwormModule {}
