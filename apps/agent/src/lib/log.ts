// One line of JSON for each thing that happens, so a message can be followed
// from the request to the answer with grep, and read by a person or a tool.
// What goes in a line is chosen where it is written: never a token, a key or
// the words a person said.

export type Level = "debug" | "info" | "warn" | "error";

const ORDER: Record<Level, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

let threshold = ORDER.info;

/// Lines below this level are not written
export function setLogLevel(level: Level) {
  threshold = ORDER[level];
}

export function logger(context: string) {
  const write =
    (level: Level) =>
    (message: string, fields: Record<string, unknown> = {}) => {
      if (ORDER[level] < threshold) return;

      const line = JSON.stringify({
        time: new Date().toISOString(),
        level,
        context,
        message,
        ...fields,
      });
      const isProblem = level === "warn" || level === "error";
      (isProblem ? console.error : console.log)(line);
    };

  return {
    debug: write("debug"),
    info: write("info"),
    warn: write("warn"),
    error: write("error"),
  };
}

/// What to log of an error: enough to find it, and the stack only where it is
/// not an error we expected
export function describeError(error: unknown) {
  if (error instanceof Error) {
    return { error: error.message, name: error.name };
  }
  return { error: String(error) };
}
