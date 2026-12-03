"use client";

import type { Edge, Node } from "@xyflow/react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { toChecks, toExits, toOrders } from "@/lib/rules/flow";
import type { RuleReading } from "@/lib/rules/readings";
import type { RuleSpec } from "@/lib/rules/spec";
import {
  addChild,
  canRemove,
  type FilterChange,
  removeAt,
  setAsset,
  setCondition,
  setFilter,
  setRebalance,
  setShare,
  symbolsIn,
} from "@/lib/strategy/edit";
import { toGraph } from "@/lib/strategy/flow/graph";
import type {
  Condition,
  Schedule,
  Side,
  Strategy,
  Via,
} from "@/types/strategy";

import { AddBlockMenu } from "./AddBlockMenu";
import {
  BlockNode,
  type BlockNodeData,
  HoverContext,
  isLit,
} from "./BlockNode";
import { CheckNode } from "./CheckNode";
import { ChecksNode } from "./ChecksNode";
import { FlowCanvas } from "./FlowCanvas";

const MARGIN = 40;

const MAX_HEIGHT = 1600;

const GAP = 14;

const NODE_TYPES = { block: BlockNode, check: CheckNode, checks: ChecksNode };

// Where the rules are set: the number of one, or taking one away. Given, the rules in the diagram are the ones to change.
export type RuleEditing = {
  change: (type: RuleSpec["type"], value: number) => void;
  // The rule's place in the list, counted from 1 as its readings are
  remove: (ruleId: number) => void;
  // For a rule that is set by more than one number
  replace: (rule: RuleSpec) => void;
};

export function StrategyCanvas({
  strategy,
  onChange,
  symbols = [],
  readings = [],
  onRule,
}: {
  strategy: Strategy;
  onChange?: (strategy: Strategy) => void;
  readings?: RuleReading[];
  symbols?: string[];
  onRule?: RuleEditing;
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const editable = !!onChange;
  const graph = useMemo(
    () =>
      toGraph(strategy, {
        tidy: true,
        folded,
        editable,
        separateRebalance: true,
      }),
    [strategy, folded, editable]
  );
  const fold = useCallback(
    (path: string) =>
      setFolded(current => {
        const next = new Set(current);
        if (!next.delete(path)) next.add(path);
        return next;
      }),
    []
  );
  const [hovered, setHovered] = useState<string>();
  const seed = useMemo(
    () => [...new Set([...symbolsIn(strategy), ...symbols])].slice(0, 5),
    [strategy, symbols]
  );

  // The nodes are made again only when the strategy or the folds change, never on hover. React Flow takes a new node object for
  // a block it has not measured, hides it until it has, and drops the lines to it meanwhile, which flickers the whole diagram.
  // Which blocks are dimmed is told to each block through `HoverContext` instead.
  const change = useRef(onChange);
  useLayoutEffect(() => {
    change.current = onChange;
  });
  const firstBelow = graph.nodes[1]?.position.y ?? 0;
  const checks = useMemo(
    () => toChecks(readings, "start", firstBelow),
    [readings, firstBelow]
  );
  const shift = checks.nodes.length ? checks.bottom + GAP - firstBelow : 0;
  const exits = useMemo(
    () => toExits(readings, "start", graph.size.height + shift + GAP),
    [readings, graph.size.height, shift]
  );
  const orders = useMemo(
    () => toOrders(readings, "start", exits.bottom + GAP),
    [readings, exits.bottom]
  );
  const share = useCallback(
    (id: string) => {
      const edge = graph.edges.find(({ target }) => target === id);
      return edge?.data.share === undefined
        ? undefined
        : {
            parent: edge.source,
            index: edge.data.order,
            value: edge.data.share,
          };
    },
    [graph.edges]
  );
  const blocks: Node<BlockNodeData, "block">[] = useMemo(
    () =>
      graph.nodes.map(node => ({
        ...node,
        position:
          node.id === "start"
            ? node.position
            : { ...node.position, y: node.position.y + shift },
        data: {
          ...node.data,
          onFold: () => fold(node.data.path),
          ...(editable &&
            node.data.block === "group" &&
            !node.data.folded && {
              adder: (
                <AddBlockMenu
                  to={node.data.title}
                  seed={seed}
                  symbols={symbols}
                  onAdd={block =>
                    change.current?.(addChild(strategy, node.data.path, block))
                  }
                />
              ),
            }),
          ...(editable &&
            share(node.id) && {
              share: share(node.id)?.value,
              onShare: (percent: number) => {
                const { parent, index } = share(node.id) ?? {
                  parent: "",
                  index: 0,
                };
                change.current?.(setShare(strategy, parent, index, percent));
              },
            }),
          ...(editable &&
            node.data.chips?.some(({ percent }) => percent !== undefined) && {
              onChipShare: (index: number, percent: number) =>
                change.current?.(
                  setShare(strategy, node.data.path, index, percent)
                ),
            }),
          ...(editable &&
            node.data.block === "filter" && {
              onFilter: (patch: FilterChange) =>
                change.current?.(setFilter(strategy, node.data.path, patch)),
              choices: [...new Set([...symbols, ...symbolsIn(strategy)])],
            }),
          ...(editable &&
            node.data.block === "rebalance" && {
              onRebalance: (patch: { drift?: number; every?: Schedule }) =>
                change.current?.(setRebalance(strategy, node.data.path, patch)),
            }),
          ...(editable &&
            node.data.block === "asset" && {
              onAsset: (held: { side?: Side; via?: Via }) =>
                change.current?.(setAsset(strategy, node.data.path, held)),
            }),
          ...(editable &&
            node.data.block === "if" && {
              onCondition: (condition: Condition) =>
                change.current?.(
                  setCondition(strategy, node.data.path, condition)
                ),
              choices: [...new Set([...symbols, ...symbolsIn(strategy)])],
            }),
          ...(editable &&
            canRemove(strategy, node.data.path) && {
              onRemove: () => {
                // What is folded is found by where it sits, and what is after the one taken out moves up
                setFolded(new Set());
                change.current?.(removeAt(strategy, node.data.path));
              },
            }),
        },
      })),
    [graph, strategy, editable, seed, symbols, shift, share, fold]
  );
  const settable = (node: (typeof checks.nodes)[number]) => {
    const type = node.data.ruleType;
    if (!onRule || node.data.kind !== "rule" || !type) return node;
    const { change, remove, replace } = onRule;
    return {
      ...node,
      data: {
        ...node.data,
        onField: node.data.field
          ? (value: number) => change(type, value)
          : undefined,
        onRemove: () => remove(node.data.ruleId ?? 0),
        onSchedule: node.data.schedule ? replace : undefined,
      },
    };
  };
  const nodes: Node[] = [
    ...blocks,
    ...checks.nodes.map(settable),
    ...exits.nodes.map(settable),
    orders.node,
  ];
  // Every top-level block hangs from the start block, so there is one line down the page and a branch to each
  const edges: Edge[] = [
    ...graph.edges,
    ...[...checks.edges, ...exits.edges, orders.edge].map(
      ({ id, source, target }) => ({
        id,
        source,
        target,
        data: { order: 0 },
      })
    ),
  ].map(edge => {
    const color =
      "label" in edge && edge.label === "Then"
        ? "#10b981"
        : "label" in edge && edge.label === "Else"
          ? "#ef4444"
          : "var(--mark)";

    return {
      ...edge,
      type: "smoothstep",
      pathOptions: { borderRadius: 14 },
      animated: true,
      style: {
        stroke: color,
        strokeWidth: 2,
        opacity:
          isLit(edge.source, hovered) && isLit(edge.target, hovered) ? 1 : 0.2,
        transition: "opacity 200ms",
      },
      labelStyle: { fill: color, fontSize: 11, fontWeight: 500 },
      labelBgStyle: { fill: "var(--color-block-surface)" },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 8,
    };
  });

  return (
    <div className="flex flex-col gap-3">
      <HoverContext value={hovered}>
        <FlowCanvas
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          height={Math.min(orders.bottom + MARGIN, MAX_HEIGHT)}
          onHover={setHovered}
        />
      </HoverContext>
    </div>
  );
}
