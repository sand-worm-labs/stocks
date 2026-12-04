export type Executable = {
  execute?: (input: never, context: never) => Promise<unknown>;
};

/// The same tool, with only what it does changed
export function withExecute<Tool extends object>(
  tool: Tool,
  execute: NonNullable<Executable["execute"]>
): Tool {
  const prototype = Object.getPrototypeOf(tool) as object | null;
  const copy = Object.create(prototype) as object;
  return Object.assign(copy, tool, { execute });
}
