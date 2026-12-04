import type { ReactNode } from "react";
import { PiCircleNotch, PiPlus } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";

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
  className: "h-9 gap-2 px-4 disabled:opacity-70",
});

type DraftHeaderProps = {
  id: string;
  name: string;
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

// The head of a strategy that is being made: where it has got to, what it is, and at most two buttons: Manage and the one thing to do next
export function DraftHeader({
  id,
  name,
  isReal,
  phase,
  status,
  confirm,
  actions,
}: DraftHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 lg:flex-nowrap">
      {/* Where it is and what it is called on one line: the idea behind it is read under Sources */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 lg:flex-nowrap [&_button]:min-w-0 [&_h1]:truncate [&_h1]:text-xl [&_h1]:leading-7 [&_input]:text-xl [&_input]:leading-7">
        <p className="text-ink-400 flex flex-none items-center gap-3 text-sm">
          <AppLink
            route="portfolios"
            className="hover:text-ink-100 transition-colors"
          >
            Strategies
          </AppLink>
          <span aria-hidden="true">/</span>
        </p>
        {isReal ? (
          <EditableName id={id} name={name} />
        ) : (
          <h1 className="font-medium">{name}</h1>
        )}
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
      </div>

      {/* The page's actions kept together, the main one last */}
      <div className="flex flex-wrap items-center gap-2 sm:flex-none">
        <AppLink
          route="newPortfolio"
          className="hover:bg-hover-bg flex h-9 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap max-xl:hidden"
        >
          <PiPlus aria-hidden="true" size={16} />
          New strategy
        </AppLink>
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
          </button>
        )}
        {actions}
        {isReal && phase !== "researching" && (
          <StrategyManage id={id} name={name} status="draft" isIconOnly />
        )}
      </div>
    </header>
  );
}
