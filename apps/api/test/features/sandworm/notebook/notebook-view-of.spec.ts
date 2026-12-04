import * as Y from "yjs";

import { notebookViewOf } from "@/features/sandworm/notebook/notebook-view-of";

function element(attributes: Record<string, unknown>) {
  const made = new Y.XmlElement("block");
  for (const [name, value] of Object.entries(attributes))
    made.setAttribute(name, value as string);
  return made;
}

// A notebook as Sandworm stores it: cells by id, their order in groups of tabs, and the dashboard's tiles
function notebook(
  cells: Record<string, Record<string, unknown>>,
  options: { hidden?: string[]; dashboard?: [string, number][] } = {}
) {
  const doc = new Y.Doc();
  for (const [id, attributes] of Object.entries(cells)) {
    doc.getMap("blocks").set(id, element(attributes));
    const tabs = new Y.Array<Y.XmlElement>();
    const isHiddenInPublished = options.hidden?.includes(id) ?? false;
    tabs.push([element({ id, isHiddenInPublished })]);
    doc.getArray("layout").push([element({ tabs })]);
  }
  for (const [blockId, y] of options.dashboard ?? [])
    doc.getMap("dashboard").set(blockId, element({ blockId, x: 0, y }));
  return doc;
}

const markdown = (text: string) => ({
  type: "MARKDOWN",
  title: "Found",
  source: new Y.Text(text),
});
const python = (result: unknown[]) => ({
  type: "PYTHON",
  title: "Growth",
  result,
});

describe("what a notebook shows", () => {
  it("gives text, charts and tables in the notebook's order", () => {
    const view = notebookViewOf(
      notebook({
        a: markdown("It fell 20%."),
        b: python([{ type: "plotly", data: [{ y: [1, 2] }], layout: {} }]),
        c: {
          type: "SQL",
          title: "Holders",
          result: {
            type: "success",
            columns: [{ name: "who" }],
            rows: [{ who: "A" }],
            count: 1,
          },
        },
      })
    );

    expect(view.dashboard).toEqual([]);
    expect(view.notebook).toMatchObject([
      { id: "a", outputs: [{ type: "markdown", text: "It fell 20%." }] },
      { id: "b", outputs: [{ type: "chart", data: [{ y: [1, 2] }] }] },
      {
        id: "c",
        outputs: [{ type: "table", columns: ["who"], rows: [["A"]] }],
      },
    ]);
  });

  it("leaves out a cell the agent hid, and one that put nothing out", () => {
    const view = notebookViewOf(
      notebook(
        { shown: markdown("Yes"), hidden: markdown("No"), quiet: python([]) },
        { hidden: ["hidden"] }
      )
    );

    expect(view.notebook.map(({ id }) => id)).toEqual(["shown"]);
  });

  it("gives the dashboard in reading order", () => {
    const view = notebookViewOf(
      notebook(
        { a: markdown("A"), b: markdown("B") },
        {
          dashboard: [
            ["a", 5],
            ["b", 0],
          ],
        }
      )
    );

    expect(view.dashboard.map(({ id }) => id)).toEqual(["b", "a"]);
  });

  it("gives the notebook's name, and how long a cell's code is without the code", () => {
    const doc = notebook({
      a: {
        ...python([{ type: "stdio", name: "stdout", text: "ok" }]),
        source: new Y.Text("secret = 1\nprint('ok')\n"),
      },
    });
    doc.getXmlFragment("title").insert(0, [new Y.XmlText("Robotics")]);

    const view = notebookViewOf(doc);

    expect(view.title).toBe("Robotics");
    expect(view.notebook).toMatchObject([{ codeLines: 2 }]);
    expect(JSON.stringify(view)).not.toContain("secret");
  });

  it("says a cell failed without passing on its traceback", () => {
    const view = notebookViewOf(
      notebook({ a: python([{ type: "error", traceback: ["secret"] }]) })
    );

    expect(view.notebook).toMatchObject([
      { type: "python", outputs: [{ type: "failed" }] },
    ]);
    expect(JSON.stringify(view)).not.toContain("secret");
  });
});
