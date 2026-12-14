import type { ScorecardSnapshot } from "@/features/research/scorecard-snapshot";
import { SCALES } from "@/features/scorecard/scales";

// The notebook's working for the scorecard: every figure, the scale it was marked on and the mark, so a mark in the report can be checked
export const buildScorecardCode = ({
  asOf,
  stocks,
}: ScorecardSnapshot) => `SCORECARD = json.loads(r'''${JSON.stringify(
  stocks.map(({ symbol, figures, scorecard }) => ({
    symbol,
    figures,
    ...scorecard,
  }))
).replaceAll("'", "\\u0027")}''')
SCALE_OF = json.loads(r'''${JSON.stringify(SCALES)}''')
print("How these stocks marked on ${asOf}. Each figure runs from the mark of 0 to the mark of 100 on its own fixed scale.")
for stock in SCORECARD:
    overall = stock.get("score")
    print(f"\\n{stock['symbol']}: " + (f"{overall:.0f} out of 100" if overall is not None else "not enough to mark it by"))
    for measure, figure in stock["figures"].items():
        scale = SCALE_OF[measure]
        mark = max(0.0, min(100.0, (figure - scale["none"]) / (scale["full"] - scale["none"]) * 100))
        print(f"  {scale['part']:<9}{measure:<16}{figure:>9.2f}   0 at {scale['none']:>6}, 100 at {scale['full']:>5}   {mark:>4.0f}")
    print("  parts: " + ", ".join(f"{name} {mark:.0f}" for name, mark in stock["parts"].items()))`;
