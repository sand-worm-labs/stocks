import type { Node, Strategy } from "@/types/strategy";

import {
  toAssetDisplay,
  toCashDisplay,
  dropUndefined,
  filterDisplay,
  groupChips,
  groupDisplay,
  toIfDisplay,
  rebalanceDisplay,
  computeShares,
  startDisplay,
} from "./display";
import { BLOCK_WIDTH, GAP, computeHeight, INDENT } from "./layout";
import type {
  BlockDisplay,
  FlowEdge,
  FlowGraph,
  FlowNode,
  GraphView,
} from "./types";
import { computeEditorHeight } from "../condition";

const isOnlyStocks = (node: Node) =>
  node.type === "group" &&
  node.children.every(child => child.node.type === "asset");

const countBlocks = (node: Node): number => {
  switch (node.type) {
    case "group":
      return (
        1 +
        node.children.reduce(
          (sum, { node: child }) => sum + countBlocks(child),
          0
        )
      );
    case "if":
      return 1 + countBlocks(node.then) + countBlocks(node.else);
    case "rebalance":
      return 1 + countBlocks(node.child);
    default:
      return 1;
  }
};

// The paths of the boxes that hold others, which can be folded away
export function findFoldablePaths(
  strategy: Strategy,
  { tidy }: GraphView = {}
): string[] {
  const paths: string[] = [];
  const walk = (node: Node, path: string) => {
    if (node.type === "group" && !(tidy && isOnlyStocks(node))) {
      paths.push(path);
      node.children.forEach(({ node: child }, i) =>
        walk(child, `${path}.${i}`)
      );
    }
    if (node.type === "if") {
      paths.push(path);
      walk(node.then, `${path}.then`);
      walk(node.else, `${path}.else`);
    }
    if (node.type === "rebalance") {
      paths.push(path);
      walk(node.child, `${path}.child`);
    }
  };
  walk(strategy.root, "root");
  return paths;
}

export function toGraph(strategy: Strategy, view: GraphView = {}): FlowGraph {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  let cursor = 0;
  let widest = 0;

  const place = (
    id: string,
    path: string,
    depth: number,
    display: BlockDisplay
  ): string => {
    const x = depth * INDENT;
    nodes.push({
      id,
      type: "block",
      position: { x, y: cursor },
      data: { ...display, path },
    });
    const isRoomy = view.editable && display.block === "filter";
    const editorRoom =
      view.editable && display.spec.type === "if" && !display.folded
        ? computeEditorHeight(display.spec.condition)
        : 0;
    cursor += computeHeight(display, isRoomy) + editorRoom + GAP;
    widest = Math.max(widest, x + BLOCK_WIDTH);
    return id;
  };

  const connect = (
    from: string,
    to: string,
    edge: Omit<FlowEdge, "id" | "source" | "target">
  ) => edges.push({ id: `${from}>${to}`, source: from, target: to, ...edge });

  // A box that holds others is drawn alone, with a count of what is behind it, when it is folded
  const placeHolder = (
    path: string,
    depth: number,
    display: BlockDisplay,
    hidden: number
  ) => {
    if (!view.folded?.has(path)) return undefined;
    return place(path, path, depth, {
      ...display,
      foldable: true,
      folded: true,
      hidden,
    });
  };

  const add = (node: Node, path: string, depth: number): string => {
    switch (node.type) {
      case "asset":
        return place(path, path, depth, toAssetDisplay(node));

      case "cash":
        return place(path, path, depth, toCashDisplay());

      case "filter":
        return place(path, path, depth, filterDisplay(node));

      case "group": {
        const display = groupDisplay(node);
        const shares = computeShares(node);

        if (view.tidy && isOnlyStocks(node)) {
          return place(path, path, depth, {
            ...display,
            chips: groupChips(node, shares),
          });
        }
        const hidden = node.children.reduce(
          (sum, { node: child }) => sum + countBlocks(child),
          0
        );
        const folded = placeHolder(path, depth, display, hidden);
        if (folded) return folded;

        const id = place(path, path, depth, { ...display, foldable: true });
        node.children.forEach(({ node: child, weight }, order) => {
          const childId = add(child, `${path}.${order}`, depth + 1);
          connect(id, childId, {
            label: shares.label(weight),
            data: dropUndefined({
              order,
              weight,
              share: shares.points(weight),
            }),
          });
        });
        return id;
      }

      case "rebalance": {
        const display = rebalanceDisplay(node);
        const folded = placeHolder(path, depth, display, countBlocks(node) - 1);
        if (folded) return folded;

        const id = place(path, path, depth, { ...display, foldable: true });
        const inside = add(node.child, `${path}.child`, depth + 1);
        connect(id, inside, { data: { order: 0 } });
        return id;
      }

      case "if": {
        const display = toIfDisplay(node);
        const folded = placeHolder(path, depth, display, countBlocks(node) - 1);
        if (folded) return folded;

        const id = place(path, path, depth, { ...display, foldable: true });
        const yes = add(node.then, `${path}.then`, depth + 1);
        const no = add(node.else, `${path}.else`, depth + 1);
        connect(id, yes, {
          sourceHandle: "then",
          label: "Then",
          data: { order: 0 },
        });
        connect(id, no, {
          sourceHandle: "else",
          label: "Else",
          data: { order: 1 },
        });
        return id;
      }
    }
  };

  const measureSize = () => ({
    width: widest,
    height: Math.max(cursor - GAP, 0),
  });
  const start = place("start", "", 0, startDisplay(strategy));

  if (view.separateRebalance && strategy.root.type === "rebalance") {
    const inside = add(strategy.root.child, "root.child", 1);
    connect(start, inside, { data: { order: 0 } });
    const apart = place("root", "root", 1, rebalanceDisplay(strategy.root));
    connect(start, apart, { data: { order: 1 } });
    return { nodes, edges, size: measureSize() };
  }

  const root = add(strategy.root, "root", 1);
  connect(start, root, { data: { order: 0 } });
  return { nodes, edges, size: measureSize() };
}
