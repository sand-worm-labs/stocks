import { MAX_LOGGED_ERROR_CHARS, MAX_TOOL_FAILURES } from "../../constants";
import { describeError, logger } from "../../lib/log";
import { type Executable, withExecute } from "./with-execute";

const log = logger("tools");

const GIVEN_UP = `Not run: this has failed ${MAX_TOOL_FAILURES} times in this turn. Don't call it again. Tell the person what you tried, the reason it gave, and what they can do.`;

/// The tools as they were, but one that fails says why in the log: the
/// framework's own line names only the kind of error. The failure still goes
/// to the model, which can act on it.
export function reportFailures<Tool extends object>(
  tools: Record<string, Tool>,
  requestId: string
) {
  const entries = Object.entries(tools).map(([key, tool]) => {
    const { execute } = tool as Executable;
    if (!execute) return [key, tool] as const;

    let failures = 0;
    const runAndReport = async (input: never, context: never) => {
      if (failures >= MAX_TOOL_FAILURES) return GIVEN_UP;
      try {
        return await execute(input, context);
      } catch (error) {
        failures += 1;
        const { error: reason, name } = describeError(error);
        log.warn("A tool failed", {
          requestId,
          tool: key,
          name,
          error: reason.slice(0, MAX_LOGGED_ERROR_CHARS),
        });
        throw error;
      }
    };

    const watched = withExecute(tool, runAndReport);
    return [key, watched] as const;
  });
  return Object.fromEntries(entries);
}
