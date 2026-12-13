import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";

import { Json } from "@/common/types/json";
import { Strategy } from "@/features/strategies/entities/strategy.entity";

@Entity("research_runs")
export class ResearchRun {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Column("text", { name: "strategy_id" }) strategyId: string;
  @ManyToOne(() => Strategy)
  @JoinColumn({ name: "strategy_id" })
  strategy?: Strategy;
  @Column("integer") version: number;
  @Column("text") source: "standin" | "sandworm" | "agent";
  @Column("text") status: "running" | "ready" | "failed";
  @CreateDateColumn({ name: "started_at", type: "timestamptz" })
  startedAt: Date;
  @Column("timestamptz", { name: "expected_at", nullable: true })
  expectedAt: Date | null;
  @Column("timestamptz", { name: "finished_at", nullable: true })
  finishedAt: Date | null;
  @Column("text", { nullable: true }) mode: "timed" | "waiting" | null;
  @Column("jsonb", { nullable: true }) settings: Json | null;
  @Column("jsonb", { nullable: true }) result: Json | null;
  @Column("text", { nullable: true }) error: string | null;
  @Column("jsonb", { nullable: true }) progress: Json | null;
  @Column("jsonb", { nullable: true }) report: Json | null;
  @Column("jsonb", { nullable: true }) orders: Json[] | null;
}
