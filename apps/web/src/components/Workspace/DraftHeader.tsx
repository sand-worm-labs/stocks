import type { ReactNode } from "react";
import { PiCircleNotch } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { StrategyManage } from "@/components/Strategy/StrategyManage";
import { Badge } from "@/components/ui/badge";
import { type Tone, TONE_DOT_CLASSNAME } from "@/constants/tone";
import { cn } from "@/lib/utils";
import type { WorkspacePhase } from "@/types/ui";

import { EditableName } from "./EditableName";

const MAIN_BUTTON = buttonVariants({
  intent: "dark",
  size: "compact",
  className: "h-11 gap-2 px-5 disabled:opacity-70",
});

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
  // Gets it ready to buy without research
  onSkip?: () => void;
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
  onSkip,
  actions,
}: DraftHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex max-w-2xl min-w-0 flex-col gap-2">
        <Badge className="w-fit gap-2 px-3 py-1">
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              TONE_DOT_CLASSNAME[status.tone]
            )}
          />
          {status.label}
        </Badge>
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
      <div className="flex flex-wrap items-center gap-2 sm:flex-none">
        {isReal && phase !== "researching" && (
          <StrategyManage id={id} name={name} status="draft" />
        )}
        {phase === "rules" && onSkip && (
          <button
            type="button"
            onClick={onSkip}
            disabled={confirm.isBusy || confirm.isBlocked}
            className={MAIN_BUTTON}
          >
            Buy without research
          </button>
        )}
        {phase === "rules" && (
          <button
            type="button"
            onClick={confirm.onConfirm}
            disabled={confirm.isBusy || confirm.isBlocked}
            className={
              onSkip
                ? buttonVariants({
                    intent: "outline",
                    size: "compact",
                    className: "h-11 gap-2 px-5 disabled:opacity-70",
                  })
                : MAIN_BUTTON
            }
          >
            {confirm.isBusy && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            {confirm.label}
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
