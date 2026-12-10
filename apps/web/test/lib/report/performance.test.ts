import { describe, expect, it } from "vitest";

import { formatMonthTick } from "@/lib/report/performance";

describe("formatMonthTick", () => {
  it("writes a month on the axis with a short year", () => {
    expect(formatMonthTick("Jan 2024")).toBe("Jan ’24");
  });

  it("leaves a label without a year as it is", () => {
    expect(formatMonthTick("Now")).toBe("Now");
  });
});
