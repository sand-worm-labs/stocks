import { Column, Entity, Index, PrimaryColumn } from "typeorm";

// What one director or officer reported doing with a company's shares. A filing never changes, so each is read once.
@Entity("insider_filings")
@Index(["ticker", "filedOn"])
export class InsiderFiling {
  @PrimaryColumn("text")
  accession!: string;

  @Column("text")
  ticker!: string;

  @Column({ name: "filed_on", type: "date" })
  filedOn!: string;

  @Column("text")
  url!: string;

  @Column("text")
  owner!: string;

  @Column({ name: "is_insider", type: "boolean" })
  isInsider!: boolean;

  // Dollars bought and sold on the open market
  @Column("double precision")
  bought!: number;

  @Column("double precision")
  sold!: number;
}
