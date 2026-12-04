import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TextBlock } from "@/components/Agent/blocks/TextBlock";

describe("what the agent writes in the chat", () => {
  it("keeps a plain sentence as it is, for the motion to stream in", () => {
    const { container } = render(<TextBlock text="Locked the rules." />);
    expect(container.querySelector("[data-stream]")).toHaveTextContent(
      "Locked the rules."
    );
  });

  it("shows markdown as it is formatted: lists, bold, code and links", () => {
    const { container } = render(
      <TextBlock
        text={
          "I found **two** stocks:\n\n- MCDc at `$281.84`\n- KOc\n\n1. Make it\n2. Wait\n\nSee [the strategy](http://localhost:3002/strategies/food-kpuh)."
        }
      />
    );
    expect(container.querySelector("[data-stream]")).toBeNull();
    expect(container.querySelector("strong")).toHaveTextContent("two");
    expect(container.querySelector("code")).toHaveTextContent("$281.84");
    expect(
      screen.getAllByRole("listitem").map(item => item.textContent)
    ).toEqual(["MCDc at $281.84", "KOc", "Make it", "Wait"]);
    expect(screen.getByRole("link", { name: "the strategy" })).toHaveAttribute(
      "href",
      "http://localhost:3002/strategies/food-kpuh"
    );
  });

  it("shows a comparison as a table, without the row of dashes", () => {
    render(
      <TextBlock
        text={"| Stock | Industry |\n| --- | :---: |\n| **XOMc** | Oil |"}
      />
    );
    expect(
      screen.getAllByRole("columnheader").map(cell => cell.textContent)
    ).toEqual(["Stock", "Industry"]);
    expect(screen.getAllByRole("cell").map(cell => cell.textContent)).toEqual([
      "XOMc",
      "Oil",
    ]);
  });

  it("makes a bare web address a link, without its closing full stop", () => {
    render(
      <TextBlock text="Open http://localhost:3002/strategies/food-kpuh." />
    );
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "http://localhost:3002/strategies/food-kpuh"
    );
  });

  it("never turns anything but a web link into a link, and never runs markup", () => {
    const { container } = render(
      <TextBlock
        text={"[bad](javascript:alert(1))\n\n<img src=x onerror=alert(1)>"}
      />
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent("<img src=x onerror=alert(1)>");
  });

  it("puts the site's logo on a link to the web, and none on the app's own", () => {
    const { container } = render(
      <TextBlock
        text={
          "[Filing](https://www.sec.gov/x) and [yours](http://localhost:3002/strategies/a)."
        }
      />
    );
    const filing = screen.getByRole("link", { name: "Filing" });
    expect(filing.querySelector("img")?.getAttribute("src")).toContain(
      "sec.gov"
    );
    expect(container.querySelectorAll("img")).toHaveLength(1);
  });
});
