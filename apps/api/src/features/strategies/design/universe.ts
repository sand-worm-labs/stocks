import { symbolsOf } from "@/features/strategies/language/evaluate";
import type {
  Node,
  Strategy,
} from "@/features/strategies/types/strategy.types";

// The stocks a strategy is about, which live in its tree (the `from` of a filter, an asset, a condition's reading): there is no second list of
// them to fall out of step with it. A change to the stocks is a change to the tree.
export const universeOf = (strategy: Strategy) => symbolsOf(strategy.root);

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
function within(node: Node, added: string[]): Node | undefined {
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
        node: within(child.node, added),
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
      const child = within(node.child, added);
      return child && { ...node, child };
    }
    default:
      return undefined;
  }
}

export class UniverseError extends Error {}

// The strategy with some stocks taken out and some put in. A strategy that would be left with no stocks, or whose shape has no list to add to,
// is refused with the reason.
export function withUniverseChanges(
  strategy: Strategy,
  { remove, add }: { remove: string[]; add: string[] }
): Strategy {
  const before = universeOf(strategy);
  const gone = new Set(remove);
  const removed = remove.filter(symbol => !before.includes(symbol));
  if (removed.length)
    throw new UniverseError(
      `${removed.join(", ")} ${removed.length === 1 ? "isn't" : "aren't"} one of the stocks this strategy is about`
    );

  const kept = add.length
    ? within(without(strategy.root, gone), add)
    : without(strategy.root, gone);
  if (!kept)
    throw new UniverseError(
      "This strategy picks its stocks in a way that has no list to add to. Remove stocks instead, or make a new strategy"
    );

  const next = { ...strategy, root: kept };
  if (universeOf(next).length === 0)
    throw new UniverseError("That would leave the strategy with no stocks");
  return next;
}
