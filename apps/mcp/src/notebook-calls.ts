// Sandworm's tools that change what a notebook shows. After one, the strategy's chat is told which notebook, so it can be drawn there.
export const SHOWS_IN_CHAT = new Set([
  "create_notebook",
  "add_cell",
  "update_cell",
  "delete_cell",
  "run_notebook",
  "set_dashboard",
]);

const NOTEBOOK_URL =
  /https?:\/\/[^\s"\\]+\/workspace\/[0-9a-f-]{36}\/documents\/[0-9a-f-]{36}[^\s"\\]*/i;

// Sandworm answers in JSON whose `url` is the notebook worked in. A cell it echoes back may link to other notebooks, so that is read first.
function readUrlField(text: string) {
  try {
    const { url } = JSON.parse(text) as { url?: unknown };
    return typeof url === "string" ? url : undefined;
  } catch {
    return undefined;
  }
}

/// The notebook's address as Sandworm's answer gives it, when it gives one
export const findNotebookUrl = (text: string) =>
  NOTEBOOK_URL.exec(readUrlField(text) ?? text)?.[0];
