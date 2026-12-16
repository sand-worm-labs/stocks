import type { RouteId } from "@/config/routes";
import type { Tone } from "@/constants/tone";
import type { Rule, StrategyRow } from "@/types/rules";

export type AgentAction = {
  label: string;
  route: RouteId;
  slug?: string;
  intent: "dark" | "outline" | "link";
  icon?: "edit";
  flow?: "skip";
};

// What Sandworm's agent does while it researches in the notebook, as the API keeps it for the strategy's chat
export type RunPart =
  | { type: "thinking"; text: string }
  | {
      type: "action";
      state: "making" | "made" | "ran";
      title: string;
      blockType?: string;
    }
  | { type: "text"; text: string }
  | { type: "asked"; text: string }
  | { type: "error"; message: string };

export type RunStatus = "running" | "done" | "failed";

// One step an agent from outside took through the Stocks MCP: what to say of it, and whether it only looked, changed the strategy, or moved money
// What puts an error right, when the person can: drawn as a button beside it (apps/api agent-message.types)
export type ErrorFix = "connect-sandworm";

export type ToolStep = {
  tool: string;
  // Where what it says came from, for a step that is a finding from the web
  url?: string;
  kind: "read" | "write" | "destructive";
  text: string;
  isError: boolean;
  fix?: ErrorFix;
};

// What the agent can ask the person to confirm. Its status is the API's, and changes as the step is carried out.
export type ProposalStatus =
  | "pending"
  | "working"
  | "done"
  | "cancelled"
  | "failed";

export type AgentStep = {
  label: string;
  state: "done" | "running" | "waiting";
  note?: string;
  url?: string;
};

// What an agent message is made of. A new kind of thing the agent can show is a new member here, a component in
// components/Agent/blocks and an entry in its registry.
// A question the agent asks with its answers offered, as the API keeps it (apps/api/src/features/agent/types/question.types.ts)
export type QuestionOption = { value: string; label: string; hint?: string };

export type QuestionInput =
  | { kind: "choice"; options: QuestionOption[]; allowsOther: boolean }
  | { kind: "stocks"; options: QuestionOption[] }
  | {
      kind: "money";
      currency: "USDC";
      min: number;
      max?: number;
      suggestions: number[];
    }
  // Fractions, so 0.2 is 20%
  | { kind: "percent"; min: number; max: number; suggestions: number[] };

export type AnswerValue = string | number | string[];

export type Question = {
  id: string;
  field: string;
  prompt: string;
  why?: string;
  input: QuestionInput;
  recommendation?: { value: AnswerValue; reason?: string };
};

export type Answer = { questionId: string; value: AnswerValue };

export type QuestionsStatus =
  | "open"
  | "answered"
  | "skipped"
  | "superseded"
  | "locked";

// What the agent asked to be traded; the prices are the pools' at the moment it is signed
export type WalletTrade = {
  action: "buy" | "sell" | "close" | "rebalance";
  amount?: number;
  symbols?: string[];
  share?: number;
};

export type AgentBlock =
  | { type: "text"; text: string }
  // Something that went wrong, on the screen's side or in answering. It isn't an answer, so it isn't drawn as one.
  | { type: "error"; text: string; fix?: ErrorFix }
  // A card of questions. `id` is the message it is in.
  | {
      type: "questions";
      id: string;
      items: Question[];
      status: QuestionsStatus;
    }
  | { type: "steps"; title?: string; steps: AgentStep[] }
  | { type: "facts"; title: string; rows: StrategyRow[] }
  | { type: "rules"; title: string; note?: string; rules: Rule[] }
  | { type: "note"; label: string; text: string; tone?: Tone }
  | { type: "chips"; label?: string; chips: string[] }
  | { type: "actions"; actions: AgentAction[] }
  // A step that moves money, which the agent has worked out and asks the person to confirm. `id` is the message it is in.
  // Sandworm's agent at work in the notebook: its thinking, the cells it writes and runs, and what it says, as it goes
  | {
      type: "sandworm-run";
      status: RunStatus;
      notebookUrl?: string;
      runner?: "sandworm" | "agent";
      parts: RunPart[];
    }
  // What an agent from outside (Claude, through the Stocks MCP) did on the strategy in one turn, a step at a time as it went
  // `notebookUrl` is the notebook the agent worked in, which is drawn in the chat
  | {
      type: "tool-run";
      client?: string;
      notebookUrl?: string;
      steps: ToolStep[];
    }
  | {
      type: "proposal";
      id: string;
      title: string;
      rows: StrategyRow[];
      status: ProposalStatus;
      confirmLabel: string;
      // Set when the card is a trade for the person's wallet to sign, which the card does itself
      trade?: WalletTrade;
    };

// `at` is when it was said, once the API has kept it
export type AgentMessage = {
  id: string;
  from: "user" | "agent";
  blocks: AgentBlock[];
  at?: string;
  // Whether the person can change these words and have them answered afresh
  isEditable?: boolean;
};

// The conversation about a strategy as the API keeps it, with what the person can ask next
export type AgentThread = {
  messages: AgentMessage[];
  suggestions: string[];
  // The ids of the strategy's notebooks that are not its research
  otherNotebooks?: string[];
  // Something is running or waiting in the strategy's queue, whoever asked for it, so it can be stopped from here
  isWorking?: boolean;
};

type AgentStatus = { label: string; tone: Tone };

export type AgentScript = {
  status: AgentStatus;
  activityHref?: string;
  messages: AgentMessage[];
};

// A button in the agent's text box, and what pressing it says for the person
export type ComposerAction = { label: string; message: string };
