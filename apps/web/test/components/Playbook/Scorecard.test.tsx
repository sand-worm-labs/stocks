import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Scorecard } from "@/components/Playbook/Scorecard";
import { readMeasures } from "@/lib/playbook/client";
import type { ScoreWeights, StockMeasure } from "@/types/playbook";

vi.mock("@/lib/playbook/client", () => ({ readMeasures: vi.fn() }));

const weights: ScoreWeights = {
  price: 1,
  business: 1,
  value: 1,
  insiders: 1,
  news: 0,
};

const stock: StockMeasure = {
  symbol: "NVDAc",
  momentum: 0.42,
  scorecard: { score: 71.8, parts: { price: 27.3, business: 95, news: 5 } },
  warnings: [],
  goodNews: [],
  isFilingsChecked: true,
  isNewsChecked: true,
};

const answer = (stocks: StockMeasure[]) =>
  vi.mocked(readMeasures).mockResolvedValue({ stocks, weights, note: "" });

beforeEach(() => vi.mocked(readMeasures).mockReset());

describe("the scorecard", () => {
  it("shows each stock's mark and its parts, saying which don't count", async () => {
    answer([stock]);
    render(<Scorecard symbols={["NVDAc"]} />);

    expect(await screen.findByText("72")).toBeInTheDocument();
    expect(screen.getByText("95")).toBeInTheDocument();
    expect(screen.getByText("News (off)")).toBeInTheDocument();
    expect(screen.getByText("+42%")).toBeInTheDocument();
  });

  it("asks again with what the person chose to count", async () => {
    answer([stock]);
    render(<Scorecard symbols={["NVDAc"]} />);
    await screen.findByText("72");

    const news = screen.getByRole("radiogroup", {
      name: "How much News counts",
      hidden: true,
    });
    fireEvent.click(news.children[1]!);

    expect(readMeasures).toHaveBeenLastCalledWith(["NVDAc"], "news:1");
  });

  it("says a stock can't be marked, as for a company that isn't listed", async () => {
    answer([{ ...stock, momentum: undefined, scorecard: { parts: {} } }]);
    render(<Scorecard symbols={["ANTc"]} />);

    expect(await screen.findByText("Not enough to mark")).toBeInTheDocument();
  });

  it("lists dealings and news with where to read them, naming each source", async () => {
    answer([
      {
        ...stock,
        insiders: {
          buyers: 1,
          bought: 9_709_680,
          sellers: 0,
          sold: 0,
          latestBuy: {
            owner: "DOE",
            date: "2026-11-04",
            url: "https://www.sec.gov/b",
          },
        },
        warnings: [
          {
            level: "notice",
            text: "Nvidia faces antitrust probe",
            date: "2026-06-20",
            url: "https://example.com/b",
            source: "News",
            via: "Currents",
          },
        ],
        goodNews: [
          {
            kind: "launch",
            text: "Nvidia unveils a chip",
            date: "2026-06-21",
            url: "https://example.com/c",
            via: "Company newsroom",
          },
        ],
      },
    ]);
    render(<Scorecard symbols={["NVDAc"]} />);

    expect(
      await screen.findByRole("link", {
        name: "News via Currents, 2026-06-20",
      })
    ).toHaveAttribute("href", "https://example.com/b");
    expect(
      screen.getByText(/1 director or officer bought \$9.7M/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Nvidia unveils a chip/)).toBeInTheDocument();
  });

  it("says what wasn't checked, so that nothing found isn't taken for good news", async () => {
    const insiders = { buyers: 0, bought: 0, sellers: 0, sold: 0 };
    answer([{ ...stock, insiders, isNewsChecked: false }]);
    render(<Scorecard symbols={["NVDAc"]} />);

    expect(
      await screen.findByText("Not checked for every stock: the news.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/Nothing flagged/)).not.toBeInTheDocument();
  });
});
