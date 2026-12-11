"use client";

import { useState } from "react";

import { StockList } from "@/components/Research/StockList";
import { DraftHeading } from "@/components/Workspace/DraftHeading";
import { NotebookLayout } from "@/components/Workspace/NotebookLayout";
import {
  StrategyListProvider,
  useStrategyList,
} from "@/components/Workspace/StrategyListContext";
import { StudioTabs } from "@/components/Workspace/StudioTabs";
import { UnwrittenActions } from "@/components/Workspace/UnwrittenActions";
import {
  DRAFT_STATUS,
  STUDIO_SECTION,
  toLockedSection,
} from "@/constants/studio";
import { type Tone } from "@/constants/tone";
import { useDesign } from "@/hooks/use-design";

import { DesignAgentPanel } from "./DesignAgentPanel";
import { DesignRules } from "./DesignRules";

type DesignStudioProps = { id: string; name: string; brief: string };

const DESIGNING: { label: string; tone: Tone } = {
  label: "Designing",
  tone: "info",
};
// There is nothing to open in these until the rules are written
const LOCKED = [
  STUDIO_SECTION.research,
  STUDIO_SECTION.backtest,
  STUDIO_SECTION.report,
].map(toLockedSection);

/// A new strategy while the person's AI designs it: the same workspace as the draft it becomes, with the name and each rule landing as the
/// AI writes them.
export function DesignStudio({ id, name, brief }: DesignStudioProps) {
  const { design, retry, stop } = useDesign(id);
  const [section, setSection] = useState(STUDIO_SECTION.rules.id);
  const symbols = design.stocks?.symbols ?? [];
  // The list beside it was read before the AI named this one, so the name is put in as it lands
  const strategies = useStrategyList().map(strategy =>
    strategy.id === id
      ? { ...strategy, name: design.name ?? strategy.name }
      : strategy
  );

  return (
    <StrategyListProvider strategies={strategies}>
      <NotebookLayout
        heading={
          <DraftHeading
            id={id}
            name={design.name ?? name}
            isReal
            status={design.phase === "done" ? DRAFT_STATUS : DESIGNING}
          />
        }
        actions={<UnwrittenActions />}
        chat={
          <DesignAgentPanel
            brief={brief}
            design={design}
            onRetry={retry}
            onStop={stop}
          />
        }
        studio={
          <StudioTabs
            current={section}
            onChange={setSection}
            sections={[
              {
                ...STUDIO_SECTION.rules,
                content: <DesignRules design={design} />,
              },
              ...LOCKED,
              {
                ...STUDIO_SECTION.stocks,
                isLocked: !symbols.length,
                content: <StockList symbols={symbols} />,
              },
              toLockedSection(STUDIO_SECTION.sources),
            ]}
          />
        }
      />
    </StrategyListProvider>
  );
}
