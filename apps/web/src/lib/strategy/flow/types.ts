import type {
  Condition,
  Indicator,
  Schedule,
  Side,
  Via,
  Weighting,
} from "@/types/strategy";

// A strategy drawn as boxes and lines, for React Flow. The strategy is the one thing that is kept: the boxes are made from it,
// and it can be made again from them. Each box carries everything it is (`spec`) and each line where it sits among its
// brothers, so nothing is lost either way, and where a box is drawn is worked out from the strategy's shape.

export type BlockKind =
  | "start"
  | "asset"
  | "cash"
  | "group"
  | "if"
  | "filter"
  | "rebalance";

export type BlockSpec =
  | { type: "start"; name: string; schedule: Schedule }
  | { type: "asset"; symbol: string; side?: Side; via?: Via }
  | { type: "cash" }
  | { type: "group"; name?: string; weighting: Weighting; days?: number }
  | { type: "if"; condition: Condition }
  | { type: "rebalance"; drift: number; every: Schedule }
  | {
      type: "filter";
      pick: "top" | "bottom";
      count: number;
      by: Indicator;
      from: string[];
      weighting?: "equal" | "inverse-volatility";
      days?: number;
    };

export type Chip = { symbol: string; note?: string; percent?: number };

export type BlockData = {
  block: BlockKind;
  title: string;
  detail?: string;
  weightType?: string;
  chips?: Chip[];
  path: string;
  spec: BlockSpec;
  foldable?: boolean;
  folded?: boolean;
  hidden?: number;
};

// What a box says before it is given a place in the graph
export type BlockDisplay = Omit<BlockData, "path">;

type EdgeData = {
  order: number;
  weight?: number;
  share?: number;
};

export type FlowNode = {
  id: string;
  type: "block";
  position: { x: number; y: number };
  data: BlockData;
};
export type FlowEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  label?: string;
  data: EdgeData;
};

export type GraphView = {
  editable?: boolean;
  tidy?: boolean;
  folded?: ReadonlySet<string>;
  separateRebalance?: boolean;
};

export type FlowGraph = {
  nodes: FlowNode[];
  edges: FlowEdge[];
  size: { width: number; height: number };
};
