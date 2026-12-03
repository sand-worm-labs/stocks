import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from "typeorm";

import type {
  AgentBlock,
  Proposal,
  Suggestions,
} from "@/features/agent/types/agent-message.types";
import type { QuestionSet } from "@/features/agent/types/question.types";

// One message of the conversation about a strategy, from the person or from the agent
@Entity("agent_messages")
export class AgentMessageRow {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Column("text", { name: "strategy_id" }) strategyId: string;
  @Column("uuid", { name: "owner_id" }) ownerId: string;
  @Column("text") author: "user" | "agent";
  @Column("jsonb") blocks: AgentBlock[];
  @Column("jsonb", { nullable: true }) proposal: Proposal | null;
  @Column("jsonb", { nullable: true }) questions: QuestionSet | null;
  // Null on a message no model wrote
  @Column("jsonb", { nullable: true }) suggestions: Suggestions | null;
  @Column("text", { nullable: true }) milestone: string | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
