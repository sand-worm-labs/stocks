import * as Y from "yjs";

import { MOST_TILES, SUMMARY_PLACEHOLDER } from "./notebook-view.constants";
import type { CellType, NotebookView, Tile } from "./notebook-view.types";
import { countCodeLines, listOutputs, readTitle } from "./outputs-of";

type Blocks = Y.Map<Y.XmlElement>;

const numberOf = (item: Y.XmlElement, name: string) =>
  Number(item.getAttribute(name) ?? 0);

// Sandworm's own names for its cells. A kind not listed is headed by its title alone.
const CELL_TYPES: Record<string, CellType> = {
  MARKDOWN: "markdown",
  RICH_TEXT: "text",
  PYTHON: "python",
  POWER_TOOLBOX: "python",
  SQL: "sql",
};

function toTile(blockId: string, block: Y.XmlElement): Tile {
  const readAttribute = (name: string): unknown => block.getAttribute(name);
  if (readAttribute("type") === "DASHBOARD_HEADER")
    return {
      id: blockId,
      kind: "heading",
      text: String(readAttribute("content") ?? ""),
    };

  return {
    id: blockId,
    kind: "cell",
    type: CELL_TYPES[String(readAttribute("type"))] ?? "other",
    title: String(readAttribute("title") ?? ""),
    codeLines: countCodeLines(block),
    outputs: listOutputs(block),
  };
}

// A cell that has put nothing out (one that only imports, or hasn't run yet) has nothing to read
const hasSomething = (tile: Tile) =>
  tile.kind === "heading" ||
  tile.outputs.some(
    output => output.type !== "markdown" || output.text !== SUMMARY_PLACEHOLDER
  );

function listTiles(blockIds: string[], blocks: Blocks) {
  const tiles = blockIds.flatMap(blockId => {
    const block = blocks.get(blockId);
    return block ? [toTile(blockId, block)] : [];
  });
  return tiles.filter(hasSomething).slice(0, MOST_TILES);
}

// The notebook's cells top to bottom, less the ones hidden from its report, which is how Sandworm says a cell is not for readers
function listCellIdsInOrder(doc: Y.Doc) {
  const groups = doc.getArray<Y.XmlElement>("layout").toArray();
  return groups.flatMap(group => {
    const tabs: unknown = group.getAttribute("tabs");
    if (!(tabs instanceof Y.Array)) return [];

    const refs = tabs.toArray() as Y.XmlElement[];
    return refs
      .filter(ref => !ref.getAttribute("isHiddenInPublished"))
      .map(ref => String(ref.getAttribute("id")));
  });
}

// The dashboard's cells in reading order: top to bottom, then left to right
function listCellIdsOnDashboard(doc: Y.Doc) {
  const items = [...doc.getMap<Y.XmlElement>("dashboard").values()];
  return items
    .toSorted(
      (first, second) =>
        numberOf(first, "y") - numberOf(second, "y") ||
        numberOf(first, "x") - numberOf(second, "x")
    )
    .map(item => String(item.getAttribute("blockId")));
}

/// What a notebook shows. Stocks chooses nothing here: the agent hides what isn't worth reading, and puts the best on the dashboard.
export function toNotebookView(doc: Y.Doc): NotebookView {
  const blocks = doc.getMap<Y.XmlElement>("blocks");
  return {
    title: readTitle(doc),
    notebook: listTiles(listCellIdsInOrder(doc), blocks),
    dashboard: listTiles(listCellIdsOnDashboard(doc), blocks),
  };
}
