import { describe, expect, it } from "vitest";

import type { RouteId } from "@/config/routes";

import { findCurrentTab } from "@/lib/navigation";

const desktop: RouteId[] = ["home", "portfolios", "markets", "activity"];
const mobile: RouteId[] = [
  "home",
  "portfolios",
  "newPortfolio",
  "markets",
  "activity",
];

describe("currentTab", () => {
  it("marks the section a page is in", () => {
    expect(findCurrentTab(desktop, "/")).toBe("home");
    expect(findCurrentTab(desktop, "/markets/NVDAc")).toBe("markets");
    expect(findCurrentTab(desktop, "/strategies/robotics-20/report")).toBe(
      "portfolios"
    );
  });

  it("puts the new-portfolio flow under New where there is a tab for it, and Portfolios where there isn't", () => {
    expect(findCurrentTab(mobile, "/strategies/new/brief")).toBe(
      "newPortfolio"
    );
    expect(findCurrentTab(desktop, "/strategies/new/brief")).toBe("portfolios");
  });

  it("marks nothing for a page outside the tabs", () => {
    expect(findCurrentTab(desktop, "/settings")).toBeUndefined();
  });
});
