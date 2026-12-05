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

/// The notebook's address as Sandworm's answer gives it, when it gives one
export const findNotebookUrl = (text: string) => NOTEBOOK_URL.exec(text)?.[0];
