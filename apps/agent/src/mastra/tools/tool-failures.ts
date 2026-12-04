import { MAX_LOGGED_ERROR_CHARS } from "../../constants";
import { describeError, logger } from "../../lib/log";

const log = logger("tools");

type Executable = {
  execute?: (input: never, context: never) => Promise<unknown>;
};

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

    const reported = async (input: never, context: never) => {
      try {
        return await execute(input, context);
      } catch (error) {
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

    // The same tool, with only what it does changed
    const watched = Object.assign(
      Object.create(Object.getPrototypeOf(tool) as object | null) as object,
      tool,
      { execute: reported }
    );
    return [key, watched] as const;
  });
  return Object.fromEntries(entries);
}
