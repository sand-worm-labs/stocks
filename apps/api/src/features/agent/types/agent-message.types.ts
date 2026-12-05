import type { Question, QuestionSetStatus } from "./question.types";
import type {
  RunPart,
  RunStatus,
} from "@/features/research/types/research-chat.types";
import type { Tone } from "@/features/research/types/tone.types";
import { RULE_STATE } from "@/features/strategies/rules/rules.constants";

// Where a link in a message leads, by the name of the page. The web app knows the addresses.
export type AgentRoute = "portfolio" | "rules" | "report" | "activity";

export type AgentAction = {
  label: string;
  route: AgentRoute;
  slug: string;
  intent: "dark" | "outline" | "link";
};

export type Fact = { label: string; value: string; term?: string };

export type ProposalStatus =
  "pending" | "working" | "done" | "cancelled" | "failed";

// One step an agent from outside took through the Stocks MCP: what to say of it, and whether it only looked, changed the strategy, or moved money
export type ToolStep = {
  tool: string;
  // Where what it says came from, for a step that is a finding from the web
  url?: string;
  kind: "read" | "write" | "destructive";
  text: string;
  isError: boolean;
};

// What a message is made of. A new kind of thing the agent can show is a new member here, and a component for it in the web app.
export type AgentBlock =
  | { type: "text"; text: string }
  // Something that went wrong on the way. It isn't an answer, and the model is not told it as one.
  | { type: "error"; text: string }
  | { type: "facts"; title: string; rows: Fact[] }
  | {
      type: "rules";
      title: string;
      note?: string;
      rules: {
        id: number;
        label: string;
        state: typeof RULE_STATE.holds | typeof RULE_STATE.broken;
        detail?: string;
      }[];
    }
  | { type: "note"; label: string; text: string; tone?: Tone }
  | { type: "chips"; label?: string; chips: string[] }
  | { type: "actions"; actions: AgentAction[] }
  // What Sandworm's agent does while it researches in the notebook, kept as it goes: its thinking, the cells it writes and runs, and what it says
  | {
      type: "sandworm-run";
      status: RunStatus;
      notebookUrl?: string;
      runner?: "sandworm" | "agent";
      parts: RunPart[];
    }
  // What an agent from outside (Claude, through the Stocks MCP) did on the strategy in one turn, a step at a time as it went
  // `notebookUrl` is the notebook whose dashboard the agent has put cells on, which the app draws
  | {
      type: "tool-run";
      client?: string;
      notebookUrl?: string;
      steps: ToolStep[];
    }
  // Questions with their answers offered. Stored on the message, apart from its blocks; `id` is the message's own. `locked` is a card
  // whose strategy can no longer be changed.
  | {
      type: "questions";
      id: string;
      items: Question[];
      status: QuestionSetStatus | "locked";
    }
  // A money step the agent asks the person to confirm. Stored without its `status` and `id`, which are the message's own.
  | {
      type: "proposal";
      id: string;
      title: string;
      rows: Fact[];
      status: ProposalStatus;
      confirmLabel: string;
    };

// The step itself, in the words the strategy's own steps take
export type ProposedStep =
  | { kind: "add-funds"; amount: number }
  | { kind: "take-out-cash"; amount: number }
  | { kind: "sell"; symbols?: string[]; share: number }
  // Ends the strategy: everything sold and the cash taken out
  | { kind: "close" }
  // Any other step the model asked for through a tool that moves money or removes something. It is run, as the person, only when they confirm.
  | { kind: "tool"; tool: string; args: Record<string, unknown> };

// A step proposed in a message, and what became of it. It is carried out once, and only after the person confirms.
export type Proposal = {
  step: ProposedStep;
  title: string;
  rows: Fact[];
  confirmLabel: string;
  status: ProposalStatus;
};

// A message as the app draws it
export type AgentMessage = {
  id: string;
  from: "user" | "agent";
  blocks: AgentBlock[];
  at: string;
};

// What the agent says back: the blocks of its message, and a step it wants confirmed, if any
export type Reply = {
  blocks: AgentBlock[];
  proposal?: Omit<Proposal, "status">;
};

// The replies a model offered under its answer, and where the strategy stood when it did. Once the strategy has moved on they
// are about something that is no longer so.
export type Suggestions = { items: string[]; stage: string };
