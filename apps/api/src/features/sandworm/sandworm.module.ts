import { Module } from "@nestjs/common";

import { AuthModule } from "@/features/auth/auth.module";

import { NotebookPublisher } from "./notebook/notebook-publisher.service";
import { NotebookViewService } from "./notebook/notebook-view.service";
import { PublishedLinks } from "./notebook/published-links.service";
import { SandwormController } from "./sandworm.controller";

@Module({
  imports: [AuthModule],
  controllers: [SandwormController],
  providers: [NotebookViewService, NotebookPublisher, PublishedLinks],
  exports: [NotebookPublisher],
})
export class SandwormModule {}
