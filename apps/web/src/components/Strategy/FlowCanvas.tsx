"use client";

import "@xyflow/react/dist/style.css";

import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeTypes,
  ReactFlow,
} from "@xyflow/react";
import { useTheme } from "next-themes";
import { useCallback, useId, useMemo, useState } from "react";

type Size = { width: number; height: number };

// The sizes with what these changes measured, and the same object when they measured nothing new
function withMeasured(
  sizes: Record<string, Size>,
  changes: NodeChangeset<Node>
) {
  let next = sizes;
  for (const change of changes.getByType("dimensions")) {
    if (change.type !== "dimensions" || !change.dimensions) continue;
    const { width, height } = change.dimensions;
    const known = next[change.id];
    if (known?.width === width && known.height === height) continue;
    next = { ...next, [change.id]: { width, height } };
  }
  return next;
}

export type FlowCanvasProps = {
  nodes: Node[];
  edges: Edge[];
  nodeTypes: NodeTypes;
  height: number;
  onHover?: (id?: string) => void;
};

export function FlowCanvas({
  nodes,
  edges,
  nodeTypes,
  height,
  onHover,
}: FlowCanvasProps) {
  const { resolvedTheme } = useTheme();
  // The same diagram can be on the page twice, and each needs its own names for what it draws
  const id = useId();
  // The nodes are made by the caller and made again as the rules change. React Flow hides a new node object, and drops its lines,
  // until it knows its size, which flickers the diagram. So each size it measures is kept here and handed back with the node.
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const onNodesChange = useCallback(
    (changes: NodeChangeset<Node>) =>
      setSizes(all => withMeasured(all, changes)),
    []
  );
  const sized = useMemo(
    () =>
      nodes.map(node =>
        sizes[node.id] ? { ...node, measured: sizes[node.id] } : node
      ),
    [nodes, sizes]
  );

  return (
    <div
      style={{ height }}
      className="border-border-secondary dark:border-border-tertiary overflow-hidden rounded-2xl border"
    >
      <ReactFlow
        id={id}
        nodes={sized}
        onNodesChange={onNodesChange}
        edges={edges}
        nodeTypes={nodeTypes}
        // This version of React Flow dresses itself for the dark by a class, not a colorMode prop
        className={resolvedTheme === "dark" ? "dark" : undefined}
        fitView
        fitViewOptions={{ padding: 0.03, maxZoom: 1 }}
        minZoom={0.4}
        nodesDraggable={false}
        nodesConnectable={false}
        zoomOnScroll={false}
        preventScrolling={false}
        onNodeMouseEnter={(_, node) => onHover?.(node.id)}
        onNodeMouseLeave={() => onHover?.(undefined)}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
