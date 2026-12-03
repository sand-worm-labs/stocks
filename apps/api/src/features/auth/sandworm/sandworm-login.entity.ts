import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

// A person's login on Sandworm, kept so research and their chat can be done there as them. It is a login to their account, so it is kept
// sealed (see sandworm-token.ts) and only ever read back here, never sent to the browser.
@Entity("sandworm_logins")
export class SandwormLoginRow {
  @PrimaryColumn("uuid", { name: "user_id" }) userId: string;
  @Column("text") sealed: string;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
