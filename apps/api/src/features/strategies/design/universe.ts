import { listSymbols } from "@/features/strategies/language/evaluate";
import type {
  Node,
  Strategy,
} from "@/features/strategies/types/strategy.types";

// The stocks a strategy is about, which live in its tree (the `from` of a filter, an asset, a condition's reading): there is no second list of
// them to fall out of step with it. A change to the stocks is a change to the tree.
export const getUniverse = (strategy: Strategy) => listSymbols(strategy.root);

// The tree without these stocks: a stock held outright becomes cash, a filter has fewer to pick from and never picks more than it has.
function without(node: Node, gone: Set<string>): Node {
  switch (node.type) {
    case "asset":
      return gone.has(node.symbol) ? { type: "cash" } : node;
    case "cash":
      return node;
    case "filter": {
      const from = node.from.filter(symbol => !gone.has(symbol));
      return {
        ...node,
        from,
        count: Math.max(1, Math.min(node.count, from.length)),
      };
    }
    case "group":
      return {
        ...node,
        children: node.children.map(child => ({
          ...child,
          node: without(child.node, gone),
        })),
      };
    case "if":
      return {
        ...node,
        then: without(node.then, gone),
        else: without(node.else, gone),
      };
    case "rebalance":
      return { ...node, child: without(node.child, gone) };
  }
}

// The tree with these stocks for a filter to pick from. Only a filter has a list of stocks to add to; a tree with none says so, rather than
// the stocks being added somewhere they would change nothing.
function addToFilter(node: Node, added: string[]): Node | undefined {
  switch (node.type) {
    case "filter": {
      const from = [...new Set([...node.from, ...added])];
      // A filter that took every stock it had still takes every one it has; one that picks the best few still picks that many
      const tookAll = node.count >= node.from.length;
      return { ...node, from, count: tookAll ? from.length : node.count };
    }
    case "group": {
      const children = node.children.map(child => ({
        ...child,
        node: addToFilter(child.node, added),
      }));
      if (children.some(({ node: inner }) => !inner)) return undefined;
      return {
        ...node,
        children: children.map(child => ({
          ...child,
          node: child.node as Node,
        })),
      };
    }
    case "rebalance": {
      const child = addToFilter(node.child, added);
      return child && { ...node, child };
    }
    default:
      return undefined;
  }
}

// A plain list is stocks held in equal parts, and nothing else
const isPlainList = (node: Node): node is Extract<Node, { type: "group" }> =>
  node.type === "group" &&
  node.weighting === "equal" &&
  node.children.every(
    ({ node: child }) => child.type === "asset" || child.type === "cash"
  );

// A plain list with stocks put in. One taken out in the same change leaves no cash behind, so a swap is a swap.
function changeList(
  list: Extract<Node, { type: "group" }>,
  gone: Set<string>,
  added: string[]
): Node {
  const kept = list.children.filter(
    ({ node }) => node.type !== "asset" || !gone.has(node.symbol)
  );
  const listed = new Set(listSymbols(list));
  const fresh = [...new Set(added)].filter(
    symbol => gone.has(symbol) || !listed.has(symbol)
  );
  const children = fresh.map(symbol => ({
    node: { type: "asset" as const, symbol },
  }));
  return { ...list, children: [...kept, ...children] };
}

// The tree after the change, or nothing when it has no list to add the new stocks to
function changeTree(root: Node, gone: Set<string>, add: string[]) {
  if (!add.length) return without(root, gone);
  if (isPlainList(root)) return changeList(root, gone, add);
  return addToFilter(without(root, gone), add);
}

export class UniverseError extends Error {}

// The strategy with some stocks taken out and some put in. A strategy that would be left with no stocks, or whose shape has no list to add to,
// is refused with the reason.
export function withUniverseChanges(
  strategy: Strategy,
  { remove, add }: { remove: string[]; add: string[] }
): Strategy {
  const before = getUniverse(strategy);
  const gone = new Set(remove);
  const removed = remove.filter(symbol => !before.includes(symbol));
  if (removed.length)
    throw new UniverseError(
      `${removed.join(", ")} ${removed.length === 1 ? "isn't" : "aren't"} one of the stocks this strategy is about`
    );

  const kept = changeTree(strategy.root, gone, add);
  if (!kept)
    throw new UniverseError(
      "This strategy picks its stocks in a way that has no list to add to. Remove stocks instead, or make a new strategy"
    );

  const next = { ...strategy, root: kept };
  if (getUniverse(next).length === 0)
    throw new UniverseError("That would leave the strategy with no stocks");
  return next;
}
