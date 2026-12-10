import { BACKTEST_LABEL } from "@/constants/studio";
import { type Tone } from "@/constants/tone";

import { DraftHeader } from "./DraftHeader";

type UnwrittenHeaderProps = {
  // None until the strategy has been made
  id?: string;
  name: string;
  status: { label: string; tone: Tone };
};

// Nothing can be run or traded until the rules are written, so the buttons are there but never pressable
const NOT_YET = { isBusy: false, isBlocked: true };
const nothing = () => {};

// The head of a strategy with no rules yet, with everything already where it will be once it has them
export function UnwrittenHeader({ id, name, status }: UnwrittenHeaderProps) {
  return (
    <DraftHeader
      id={id}
      name={name}
      isReal={Boolean(id)}
      phase="rules"
      status={status}
      confirm={{ label: BACKTEST_LABEL, onConfirm: nothing, ...NOT_YET }}
      trade={{ onTrade: nothing, ...NOT_YET }}
    />
  );
}
