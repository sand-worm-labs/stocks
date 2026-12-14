import {
  filingWarnings,
  newsFindings,
  newsNames,
} from "@/features/company/warnings";
import type { HeadlineKind } from "@/features/news/news.types";

const now = Date.parse("2026-06-30");
const filing = (date: string, ...items: string[]) => ({
  date,
  items,
  url: `https://www.sec.gov/${date}`,
});

describe("what to be wary of in a company's filings", () => {
  it("says the serious and the notable, each once, and only while it is news", () => {
    const found = filingWarnings(
      [
        filing("2026-06-20", "5.02", "9.01"),
        filing("2026-06-10", "5.02"),
        filing("2026-03-01", "4.02"),
        // Too long ago for a change of officers, and a routine matter
        filing("2026-04-01", "5.02"),
        filing("2026-06-25", "2.02"),
        filing("2025-09-01", "1.03"),
      ],
      now
    );

    expect(found.map(({ level, date }) => [level, date])).toEqual([
      ["notice", "2026-06-20"],
      ["serious", "2026-03-01"],
    ]);
    expect(found[1]).toMatchObject({
      text: "Said earlier financial statements can't be relied on",
      source: "SEC filing",
      url: "https://www.sec.gov/2026-03-01",
    });
  });
});

describe("what the news says", () => {
  const now = Date.parse("2026-06-30");
  const headline = (kind: HeadlineKind, date: string) => ({
    kind,
    date,
    title: `${kind} ${date}`,
    url: `https://example.com/${kind}/${date}`,
    provider: "Currents",
  });

  it("calls a company what headlines call it", () => {
    expect(newsNames("NVDA", "NVIDIA Corporation")).toEqual(["NVIDIA"]);
    expect(newsNames("TSLA", "Tesla, Inc.")).toEqual(["Tesla"]);
    expect(newsNames("GOOGL", "Alphabet Inc. Class A")).toEqual([
      "Alphabet",
      "Google",
    ]);
  });

  it("lists the most serious trouble first, so newer small news never pushes it out", () => {
    const { warnings } = newsFindings(
      [
        headline("layoffs", "2026-06-29"),
        headline("downgrade", "2026-06-28"),
        headline("layoffs", "2026-06-27"),
        headline("hack", "2026-06-10"),
        headline("launch", "2026-06-29"),
        headline("other", "2026-06-29"),
      ],
      now
    );

    expect(warnings.map(({ kind }) => kind)).toEqual([
      "hack",
      "downgrade",
      "layoffs",
    ]);
    expect(warnings[0]).toMatchObject({ source: "News", via: "Currents" });
  });

  it("keeps what may be good news apart, and leaves out what is over a month old", () => {
    const { goodNews, warnings } = newsFindings(
      [
        headline("launch", "2026-06-20"),
        headline("contract", "2026-06-25"),
        headline("legal", "2026-05-01"),
      ],
      now
    );

    expect(goodNews.map(({ kind }) => kind)).toEqual(["contract", "launch"]);
    expect(warnings).toEqual([]);
  });
});
