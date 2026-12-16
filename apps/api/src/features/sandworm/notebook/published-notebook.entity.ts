import { Column, Entity, PrimaryColumn } from "typeorm";

// A notebook's public address once Sandworm has published it, so it can still be opened when the person's Sandworm login has run out
@Entity("published_notebooks")
export class PublishedNotebook {
  @PrimaryColumn("text", { name: "user_id" }) userId: string;
  @PrimaryColumn("text", { name: "document_id" }) documentId: string;
  @Column("text") url: string;
}
