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
  // The cell's last run ended in an error. What the error said stays in the notebook.
  | { type: "failed" }
  // Something the cell has that Stocks can't draw: the person is told to open the notebook for it
  | { type: "unshown"; why: string };

// What kind of cell it is, which says how it is headed
export type CellType = "markdown" | "text" | "python" | "sql" | "other";

export type Tile =
  | { id: string; kind: "heading"; text: string }
  | {
      id: string;
      kind: "cell";
      type: CellType;
      title: string;
      // How long the code of a cell that runs is. The code itself stays in the notebook.
      codeLines?: number;
      outputs: Output[];
    };

// A notebook as the app shows it: its cells in order, less those the agent hid, and what the agent put on its dashboard, if anything
export type NotebookView = {
  title: string;
  notebook: Tile[];
  dashboard: Tile[];
};
