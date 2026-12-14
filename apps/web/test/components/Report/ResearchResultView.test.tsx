import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ResearchResultView } from "@/components/Report/ResearchResultView";
import { researchResultSchema } from "@/lib/research/result";

// The charts draw nothing here; the links and numbers of the parts are what is looked at
vi.mock("@/components/Report/Lines", () => ({ Lines: () => null }));
vi.mock("@/components/Report/WhatIf", () => ({ WhatIf: () => null }));

const NOTEBOOK =
  "https://app.sandwormlab.xyz/workspace/w/documents/d/notebook/edit";
const series = (name: string) => ({
  name,
  points: [
    { label: "2024-01", value: 1 },
    { label: "2024-02", value: 1.1 },
  ],
});

const base = researchResultSchema.parse({
  headline: "Ahead of the market",
  summary: "It beat the S&P 500.",
  metrics: [{ label: "Return a year", value: "+12%" }],
  charts: [
    {
      title: "Growth of 1 USDC",
      kind: "growth",
      series: [series("Strategy"), series("S&P 500")],
    },
    {
      title: "Drop from the high",
      kind: "drop",
      series: [series("Strategy"), series("S&P 500")],
    },
  ],
  checks: [{ tone: "good", text: "Inside the limit." }],
  holdings: [{ symbol: "NVDAc", weight: 0.5, riskShare: 0.6 }],
  selection: [{ symbol: "NVDAc", text: "Picked for chips." }],
  notebook: { title: "Research", url: NOTEBOOK },
});

const hrefs = () =>
  screen
    .getAllByRole("link", {
      name: /Open in notebook|See how it was worked out/,
    })
    .map(link => link.getAttribute("href"));

describe("a report that is backed by one notebook", () => {
  it("links each part to its own block of the notebook, so the notebook can scroll to it", () => {
    const result = {
      ...base,
      blocks: {
        answer: "b1",
        growth: "b3",
        checks: "b4",
        drawdown: "b5",
        risk: "b6",
        stocks: "b8",
      },
    };
    render(<ResearchResultView result={result} amount={500} />);

    // Sources has no block here, so it opens the notebook itself
    expect(hrefs()).toEqual([
      ...["b1", "b4", "b3", "b5", "b6", "b8"].map(
        block => `${NOTEBOOK}?block=${block}`
      ),
      NOTEBOOK,
    ]);
  });

  it("numbers the parts as the notebook does, whichever parts the report shows", () => {
    render(<ResearchResultView result={base} amount={500} />);
    // Growth is part 3 and the drop is part 5 in the notebook, though the report has no part between them
    const growth = screen.getByRole("heading", { name: /Growth of 1 USDC/ });
    const drop = screen.getByRole("heading", { name: /Drop from the high/ });
    expect(growth).toHaveTextContent(/^3/);
    expect(drop).toHaveTextContent(/^5/);
  });

  it("sends a part with no block of its own to the notebook itself", () => {
    render(<ResearchResultView result={base} amount={500} />);
    expect(new Set(hrefs())).toEqual(new Set([NOTEBOOK]));
  });
});

describe("the checks behind a verdict", () => {
  const evidence = {
    rating: "weak" as const,
    checks: [
      {
        label: "Against the S&P 500",
        passed: "no" as const,
        text: "Behind just holding it.",
      },
      {
        label: "More than luck",
        passed: "unknown" as const,
        text: "Too short to say.",
      },
    ],
    periods: "In 3-month stretches it averaged: flat ones +1.0%.",
    caveat: "Not a chance of profit.",
  };

  it("lists each check with what it found, says its mark in words, and what the verdict is not", () => {
    render(<ResearchResultView result={{ ...base, evidence }} amount={500} />);

    const card = screen.getByRole("heading", { name: /Does it hold up/ });
    expect(card).toBeInTheDocument();
    expect(screen.getByText("Against the S&P 500")).toHaveTextContent(
      "Did not pass"
    );
    expect(screen.getByText("More than luck")).toHaveTextContent("Not checked");
    expect(screen.getByText("Behind just holding it.")).toBeInTheDocument();
    expect(screen.getByText(evidence.periods)).toBeInTheDocument();
    expect(screen.getByText(evidence.caveat)).toBeInTheDocument();
  });

  it("goes with the answer, not with the half that shows past prices", () => {
    render(
      <ResearchResultView
        result={{ ...base, evidence }}
        amount={500}
        show="backtest"
      />
    );
    expect(screen.queryByText(evidence.caveat)).not.toBeInTheDocument();
  });

  it("is kept when a result is read in", () => {
    const { evidence: kept } = researchResultSchema.parse({
      ...base,
      evidence,
    });
    expect(kept).toEqual(evidence);
  });
});

describe("how the stocks scored", () => {
  const scorecard = {
    asOf: "2026-12-14",
    stocks: [
      { symbol: "NVDAc", score: 71.8, parts: { price: 27.3, business: 95 } },
      { symbol: "ANTc", parts: {} },
    ],
  };

  it("shows each stock's marks as they stood that day, with a dash for one not marked", () => {
    render(<ResearchResultView result={{ ...base, scorecard }} amount={500} />);

    expect(screen.getByText("How they scored")).toBeInTheDocument();
    expect(screen.getByText("72")).toBeInTheDocument();
    expect(screen.getByText(/As they stood on 2026-12-14/)).toBeInTheDocument();
    // A part nobody was marked on has no column
    expect(screen.queryByText("News")).not.toBeInTheDocument();
  });
});
