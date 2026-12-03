"use client";

import { FlowLayout } from "@/components/Flow/FlowLayout";
import { StepProgress } from "@/components/Flow/StepProgress";
import { Badge } from "@/components/ui/badge";
import { useDesign } from "@/hooks/use-design";

import { DesignAgentPanel } from "./DesignAgentPanel";
import { DesignCanvas } from "./DesignCanvas";
import { TypedText } from "./TypedText";

type DesignStudioProps = { id: string; brief: string };

/// A new strategy while the person's AI designs it: the page starts blank, the agent slides in beside it, and the name and each rule land as
/// it writes them. Laid out as the strategy it becomes, so when it is done the page turns into the rules to confirm without moving.
export function DesignStudio({ id, brief }: DesignStudioProps) {
  const { design, retry } = useDesign(id);

  return (
    <FlowLayout
      steps={<StepProgress current="rules" />}
      aside={<DesignAgentPanel brief={brief} design={design} onRetry={retry} />}
    >
      <div className="flex flex-col gap-6">
        <header className="flex max-w-2xl flex-col gap-2">
          <Badge className="w-fit gap-2 px-3 py-1">
            <span
              aria-hidden="true"
              className="size-1.5 animate-pulse rounded-full bg-violet-500"
            />
            {design.phase === "done" ? "Draft" : "Designing"}
          </Badge>
          <h1 className="min-h-10 text-2xl font-medium md:text-[32px] md:leading-10">
            {design.name ? (
              <TypedText text={design.name} />
            ) : (
              <span
                aria-label="Naming it"
                className="skeleton inline-block h-8 w-72 max-w-full rounded-lg align-middle"
              />
            )}
          </h1>
          <p className="text-ink-400 text-sm">&ldquo;{brief}&rdquo;</p>
        </header>

        <section aria-label="Rules" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-medium">Rules</h2>
            <span className="text-ink-400 text-sm">
              {design.phase === "done"
                ? "Written. Read them, then confirm."
                : "Your AI is writing them…"}
            </span>
          </div>
          <DesignCanvas design={design} />
        </section>
      </div>
    </FlowLayout>
  );
}
