// One thing a cell on the dashboard shows. A new kind is a member here and a case in the web app's `DashboardOutput`.
export type Output =
  | { type: "markdown"; text: string }
  | { type: "text"; text: string }
  | { type: "html"; html: string }
  | { type: "image"; data: string }
  | { type: "chart"; data: unknown[]; layout: Record<string, unknown> }
  | {
      type: "table";
      columns: string[];
      rows: unknown[][];
      rowCount: number;
    }
  // Something the cell has that Stocks can't draw: the person is told to open the notebook for it
  | { type: "unshown"; why: string };

export type Tile =
  | { id: string; kind: "heading"; text: string }
  | { id: string; kind: "cell"; title: string; outputs: Output[] };

// A notebook as the app shows it: its cells in order, less those the agent hid, and what the agent put on its dashboard, if anything
export type NotebookView = { notebook: Tile[]; dashboard: Tile[] };
