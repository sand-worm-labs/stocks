const NOTEBOOK_PATH =
  /\/workspace\/([0-9a-f-]{36})\/documents\/([0-9a-f-]{36})/i;

export type Notebook = { url: string; workspaceId: string; id: string };

/// Which notebook a Sandworm link leads to, or nothing when it leads to none
export function findNotebookAt(url: string): Notebook | undefined {
  const [, workspaceId, id] = NOTEBOOK_PATH.exec(url) ?? [];
  if (!workspaceId || !id) return undefined;
  return { url, workspaceId, id };
}
