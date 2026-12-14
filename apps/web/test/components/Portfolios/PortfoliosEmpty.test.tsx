import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PortfoliosEmpty } from "@/components/Portfolios/PortfoliosEmpty";
import { STARTER_IDEAS } from "@/constants/empty-state";

describe("a person with no strategies", () => {
  it("is offered a new one, and ideas that fill the box", () => {
    render(<PortfoliosEmpty />);

    const create = screen.getByRole("link", { name: "Create a strategy" });
    expect(create.getAttribute("href")).toBe("/strategies/new");

    const { label, idea } = STARTER_IDEAS[0]!;
    const link = screen.getByRole("link", { name: label });
    const href = new URL(link.getAttribute("href")!, "http://app");
    expect(href.pathname).toBe("/strategies/new/brief");
    expect(href.searchParams.get("idea")).toBe(idea);
  });

  it("gets no second button where the header has one", () => {
    render(<PortfoliosEmpty hasNewButton />);

    expect(
      screen.queryByRole("link", { name: "Create a strategy" })
    ).toBeNull();
  });
});
