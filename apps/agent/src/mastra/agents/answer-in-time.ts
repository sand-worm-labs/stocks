import { WRITE_UP_SHARE } from "../../constants";
import type { Config } from "../../config";

/// Run before each step of a message. Near its time or step limit the model may call nothing more, so the person gets an answer from
/// what was done instead of none.
export function answerInTime(config: Config, startedAt: number) {
  const writeBy = startedAt + config.maxSeconds * 1000 * WRITE_UP_SHARE;
  return ({ stepNumber }: { stepNumber: number }) => {
    const isLastStep = stepNumber >= config.maxSteps - 1;
    const isOutOfTime = Date.now() >= writeBy;
    if (!isLastStep && !isOutOfTime) return undefined;

    return { toolChoice: "none" as const };
  };
}
