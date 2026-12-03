import * as Y from "yjs";

import { MOST_TILES } from "./notebook-view.constants";
import type { NotebookView, Tile } from "./notebook-view.types";
import { outputsOf } from "./outputs-of";

type Blocks = Y.Map<Y.XmlElement>;

const numberOf = (item: Y.XmlElement, name: string) =>
  Number(item.getAttribute(name) ?? 0);

function tileOf(blockId: string, block: Y.XmlElement): Tile {
  const attribute = (name: string): unknown => block.getAttribute(name);
  if (attribute("type") === "DASHBOARD_HEADER")
    return {
      id: blockId,
      kind: "heading",
      text: String(attribute("content") ?? ""),
    };

  return {
    id: blockId,
    kind: "cell",
    title: String(attribute("title") ?? ""),
    outputs: outputsOf(block),
  };
}

// A cell that has put nothing out (one that only imports, or hasn't run yet) has nothing to read
const hasSomething = (tile: Tile) =>
  tile.kind === "heading" || tile.outputs.length > 0;

function tilesOf(blockIds: string[], blocks: Blocks) {
  const tiles = blockIds.flatMap(blockId => {
    const block = blocks.get(blockId);
    return block ? [tileOf(blockId, block)] : [];
  });
  return tiles.filter(hasSomething).slice(0, MOST_TILES);
}

// The notebook's cells top to bottom, less the ones hidden from its report, which is how Sandworm says a cell is not for readers
function cellIdsInOrder(doc: Y.Doc) {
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
function cellIdsOnDashboard(doc: Y.Doc) {
  const items = [...doc.getMap<Y.XmlElement>("dashboard").values()];
  return items
    .toSorted(
      (a, b) =>
        numberOf(a, "y") - numberOf(b, "y") ||
        numberOf(a, "x") - numberOf(b, "x")
    )
    .map(item => String(item.getAttribute("blockId")));
}

/// What a notebook shows. Stocks chooses nothing here: the agent hides what isn't worth reading, and puts the best on the dashboard.
export function notebookViewOf(doc: Y.Doc): NotebookView {
  const blocks = doc.getMap<Y.XmlElement>("blocks");
  return {
    notebook: tilesOf(cellIdsInOrder(doc), blocks),
    dashboard: tilesOf(cellIdsOnDashboard(doc), blocks),
  };
}
