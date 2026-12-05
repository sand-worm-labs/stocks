// A research notebook as the API gives it to be drawn: its cells in order, and what the agent put on its dashboard, if anything

export type NotebookOutput =
  | { type: "markdown"; text: string }
  | { type: "text"; text: string }
  | { type: "html"; html: string }
  | { type: "image"; data: string }
  | { type: "chart"; data: unknown[]; layout: Record<string, unknown> }
  | { type: "table"; columns: string[]; rows: unknown[][]; rowCount: number }
  | { type: "failed" }
  | { type: "unshown"; why: string };

export type CellType = "markdown" | "text" | "python" | "sql" | "other";

export type NotebookTile =
  | { id: string; kind: "heading"; text: string }
  | {
      id: string;
      kind: "cell";
      type: CellType;
      title: string;
      codeLines?: number;
      outputs: NotebookOutput[];
    };

export type NotebookView = {
  title: string;
  notebook: NotebookTile[];
  dashboard: NotebookTile[];
};

export type NotebookRef = {
  workspaceId: string;
  documentId: string;
  // Goes up when something is done in it, which has it read again at once
  revision?: number;
};

// A read that never answers would stop the notebook being looked at again
const READ_TIMEOUT_MS = 60_000;

export async function loadNotebookView({
  workspaceId,
  documentId,
}: NotebookRef): Promise<NotebookView> {
  const response = await fetch(
    `/api/sandworm/notebooks/${workspaceId}/${documentId}/view`,
    { signal: AbortSignal.timeout(READ_TIMEOUT_MS) }
  );
  if (!response.ok)
    throw new Error(`The notebook could not be read (${response.status})`);
  return (await response.json()) as NotebookView;
}
