import { BACKTEST_LABEL } from "@/constants/studio";

import { DraftActions } from "./DraftActions";

// Nothing can be run or traded until the rules are written, so the buttons are there but never pressable
const NOT_YET = { isBusy: false, isBlocked: true };
const nothing = () => {};

// The buttons of a strategy with no rules yet, already where they will be once it has them
export function UnwrittenActions() {
  return (
    <DraftActions
      isReal={false}
      phase="rules"
      confirm={{ label: BACKTEST_LABEL, onConfirm: nothing, ...NOT_YET }}
      trade={{ onTrade: nothing, ...NOT_YET }}
    />
  );
}
