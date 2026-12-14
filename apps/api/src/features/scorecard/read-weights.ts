import { PARTS, type Part } from "./scales";
import { DEFAULT_WEIGHTS, type Weights } from "./score";

const isPart = (name: string): name is Part =>
  (PARTS as readonly string[]).includes(name);

/// How much each part counts, as written in an address: "price:2,news:1". What isn't named, or isn't 0, 1 or 2, keeps its usual weight.
export function readWeights(written = ""): Weights {
  const named = written.split(",").flatMap(one => {
    const [part = "", weight = ""] = one.split(":").map(each => each.trim());
    if (!isPart(part) || !["0", "1", "2"].includes(weight)) return [];
    return [[part, Number(weight)] as const];
  });
  return { ...DEFAULT_WEIGHTS, ...Object.fromEntries(named) };
}
