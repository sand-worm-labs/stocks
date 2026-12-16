import type { ReactNode } from "react";

import type { AgentBlock } from "@/types/agent";

import { ActionsBlock } from "./ActionsBlock";
import { ChipsBlock } from "./ChipsBlock";
import { ErrorBlock } from "./ErrorBlock";
import { FactsBlock } from "./FactsBlock";
import { NoteBlock } from "./NoteBlock";
import { ProposalBlock } from "./ProposalBlock";
import { QuestionsBlock } from "./QuestionsBlock";
import { RulesBlock } from "./RulesBlock";
import { SandwormRunBlock } from "./SandwormRunBlock";
import { StepsBlock } from "./StepsBlock";
import { TextBlock } from "./TextBlock";
import { ToolRunBlock } from "./ToolRunBlock";

type Renderers = {
  [K in AgentBlock["type"]]: (props: {
    block: Extract<AgentBlock, { type: K }>;
  }) => ReactNode;
};

const RENDERERS: Renderers = {
  text: ({ block }) => <TextBlock text={block.text} />,
  error: ({ block }) => <ErrorBlock text={block.text} fix={block.fix} />,
  steps: StepsBlock,
  facts: FactsBlock,
  rules: RulesBlock,
  note: NoteBlock,
  chips: ChipsBlock,
  actions: ActionsBlock,
  proposal: ProposalBlock,
  questions: QuestionsBlock,
  "sandworm-run": SandwormRunBlock,
  "tool-run": ToolRunBlock,
};

export function BlockView({ block }: { block: AgentBlock }) {
  const Render = RENDERERS[block.type] as (props: {
    block: AgentBlock;
  }) => ReactNode;
  return <Render block={block} />;
}
