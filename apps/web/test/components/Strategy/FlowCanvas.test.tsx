import { act, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { FlowCanvas } from "@/components/Strategy/FlowCanvas";

type Given = {
  nodes: { id: string; measured?: { width: number; height: number } }[];
  onNodesChange: (changes: unknown) => void;
};
const given: Given[] = [];

vi.mock("@xyflow/react", () => ({
  ReactFlow: (props: Given) => {
    given.push(props);
    return null;
  },
  Background: () => null,
  Controls: () => null,
  BackgroundVariant: { Dots: "dots" },
}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light" }),
}));

const nodes = (): ComponentProps<typeof FlowCanvas>["nodes"] => [
  { id: "a", position: { x: 0, y: 0 }, data: {} },
];
const canvas = () => (
  <FlowCanvas nodes={nodes()} edges={[]} nodeTypes={{}} height={100} />
);

describe("the diagram's canvas", () => {
  // A node handed back without its size is hidden until it is measured again, which flickers the diagram
  it("hands a node made again the size that was measured for it", () => {
    const { rerender } = render(canvas());
    const measured = {
      id: "a",
      type: "dimensions",
      dimensions: { width: 780, height: 52 },
    };
    const changes = { getByType: () => [measured] };
    act(() => given.at(-1)!.onNodesChange(changes));
    rerender(canvas());

    expect(given.at(-1)!.nodes[0]!.measured).toEqual({
      width: 780,
      height: 52,
    });
  });
});
