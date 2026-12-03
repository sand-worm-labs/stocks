import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PriceWarnings } from "@/components/Trading/PriceWarnings";
import type { Portfolio, PriceCheck } from "@/types/portfolios";

const portfolio = (priceChecks: PriceCheck[]) =>
  ({ id: "p", priceChecks }) as unknown as Portfolio;
const check: PriceCheck = {
  symbol: "SNDKc",
  problem: "off-market",
  message: "SNDKc is far from the real price.",
};

describe("price warnings", () => {
  it("says nothing when every price is sound", () => {
    const { container } = render(
      <PriceWarnings portfolios={[portfolio([])]} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("says each problem once, however many strategies hold the stock", () => {
    render(
      <PriceWarnings portfolios={[portfolio([check]), portfolio([check])]} />
    );
    expect(screen.getAllByText(check.message)).toHaveLength(1);
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
