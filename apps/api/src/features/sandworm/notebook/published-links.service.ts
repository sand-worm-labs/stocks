import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

import { PublishedNotebook } from "./published-notebook.entity";

// Each person's published notebook links, kept as Sandworm gives them. The link never changes once made, so the last one kept is the one.
@Injectable()
export class PublishedLinks {
  constructor(private readonly dataSource: DataSource) {}

  private get rows() {
    return this.dataSource.getRepository(PublishedNotebook);
  }

  async keep(userId: string, documentId: string, url: string) {
    await this.rows.upsert({ userId, documentId, url }, [
      "userId",
      "documentId",
    ]);
  }

  async find(userId: string, documentId: string) {
    const row = await this.rows.findOne({ where: { userId, documentId } });
    return row?.url;
  }
}
