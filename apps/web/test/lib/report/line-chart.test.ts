import { describe, expect, it } from "vitest";

import {
  buildLineChart,
  longDate,
  shortDate,
  tickLabels,
} from "@/lib/report/line-chart";

const labels = Array.from({ length: 101 }, (_, i) => `d${i}`);

describe("tickLabels", () => {
  it("puts each in the middle of its own stretch, clear of the ends", () => {
    expect(tickLabels(labels, 4)).toEqual(["d12", "d37", "d63", "d88"]);
  });

  it("keeps every label when there are few", () => {
    expect(tickLabels(["a", "b", "c"])).toEqual(["a", "b", "c"]);
  });
});

describe("dates", () => {
  it("reads an ISO date short on the axis and in full in the tooltip", () => {
    expect(shortDate("2023-12-18")).toBe("Dec 2023");
    expect(longDate("2023-12-18")).toBe("18 Dec 2023");
  });

  it("leaves a label that is not a date as it is", () => {
    expect(shortDate("Week 3")).toBe("Week 3");
  });
});

describe("lineChart", () => {
  const series = [
    {
      name: "Strategy",
      points: labels.map((label, i) => ({ label, value: i })),
    },
    {
      name: "S&P 500",
      points: labels.map((label, i) => ({ label, value: i / 2 })),
    },
  ];

  it("fills only the strategy's line when asked for an area", () => {
    const { data } = buildLineChart({ series, format: "percent", area: true });
    expect(data[0]).toMatchObject({ fill: "tozeroy" });
    expect(data[1]).not.toHaveProperty("fill");
  });

  it("draws a marked level as a dotted line with its label", () => {
    const { layout } = buildLineChart({
      series,
      format: "percent",
      mark: { label: "You'd panic here", value: -30 },
    });
    expect(layout.shapes).toHaveLength(1);
    expect(layout.annotations?.[0]).toMatchObject({
      text: "You'd panic here",
      y: -30,
    });
  });
});
