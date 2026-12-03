import type { ReactNode } from "react";
import { PiArrowRight, PiCircleNotch } from "react-icons/pi";

import { StrategyManage } from "@/components/Strategy/StrategyManage";
import { buttonClassName } from "@/components/ui/button";
import { type Tone, TONE_DOT_CLASSNAME } from "@/constants/tone";
import { cn } from "@/lib/utils";
import type { WorkspacePhase } from "@/types/ui";

import { EditableName } from "./EditableName";

const MAIN_BUTTON = buttonClassName({ variant: "brand", size: "lg" });

type DraftHeaderProps = {
  id: string;
  name: string;
  brief: string;
  // A strategy the person made, which can be renamed and managed
  isReal: boolean;
  phase: WorkspacePhase;
  status: { label: string; tone: Tone };
  confirm: {
    label: string;
    onConfirm: () => void;
    isBusy: boolean;
    isBlocked: boolean;
  };
  // What takes the main button's place once the results are in
  actions?: ReactNode;
};

// The head of a strategy that is being made: where it has got to, what it is, and the one thing to do next
export function DraftHeader({
  id,
  name,
  brief,
  isReal,
  phase,
  status,
  confirm,
  actions,
}: DraftHeaderProps) {
  return (
    <header className="from-sandworm/15 via-sandworm/5 flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-linear-to-br to-transparent p-5">
      <div className="flex max-w-2xl min-w-0 flex-col gap-2">
        <span className="bg-block-surface flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-medium shadow-sm">
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              TONE_DOT_CLASSNAME[status.tone]
            )}
          />
          {status.label}
        </span>
        {isReal ? (
          <EditableName id={id} name={name} />
        ) : (
          <h1 className="text-2xl font-medium md:text-[32px] md:leading-10">
            {name}
          </h1>
        )}
        <p className="text-ink-400 text-sm">&ldquo;{brief}&rdquo;</p>
      </div>

      {/* The page's actions kept together, the main one last */}
      <div className="flex flex-none items-center gap-2">
        {isReal && phase !== "researching" && (
          <StrategyManage id={id} name={name} status="draft" isIconOnly />
        )}
        {phase === "rules" && (
          <button
            type="button"
            onClick={confirm.onConfirm}
            disabled={confirm.isBusy || confirm.isBlocked}
            className={MAIN_BUTTON}
          >
            {confirm.isBusy && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            {confirm.label}
            {!confirm.isBusy && <PiArrowRight aria-hidden="true" />}
          </button>
        )}
        {phase === "researching" && (
          <button type="button" disabled className={MAIN_BUTTON}>
            <PiCircleNotch aria-hidden="true" className="animate-spin" />
            Researching…
          </button>
        )}
        {actions}
      </div>
    </header>
  );
}
