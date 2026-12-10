import { StrategyManage } from "@/components/Strategy/StrategyManage";
import { Badge } from "@/components/ui/badge";
import { type Tone, TONE_DOT_CLASSNAME } from "@/constants/tone";
import { cn } from "@/lib/utils";

import { EditableName } from "./EditableName";

type DraftHeadingProps = {
  // None on the page that starts one
  id?: string;
  name: string;
  // A strategy the person made, which can be renamed and managed
  isReal: boolean;
  status: { label: string; tone: Tone };
  // Managing waits while a backtest runs
  isBusy?: boolean;
};

// What a strategy being made is called and where it has got to, with Manage at the far end
export function DraftHeading({
  id,
  name,
  isReal,
  status,
  isBusy,
}: DraftHeadingProps) {
  const isOwn = isReal && Boolean(id);

  return (
    <>
      {isOwn ? (
        <EditableName id={id!} name={name} />
      ) : (
        <h1 className="font-medium">{name}</h1>
      )}
      <Badge className="w-fit flex-none gap-2 px-3 py-1">
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            TONE_DOT_CLASSNAME[status.tone]
          )}
        />
        {status.label}
      </Badge>
      {isOwn && !isBusy && (
        <span className="ml-auto flex-none">
          <StrategyManage id={id!} name={name} status="draft" isIconOnly />
        </span>
      )}
    </>
  );
}
