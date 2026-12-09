import {
  listSources,
  writeSourcesCell,
} from "@/features/agent/conversation/sources-of";

describe("the sources a note cites", () => {
  it("keeps each link once, named by its title, or by its site when it has none", () => {
    const note =
      "Orders rose ([Reuters](https://reuters.com/a)). See https://www.sec.gov/f.htm, and [again](https://reuters.com/a).";
    expect(listSources(note)).toEqual([
      { title: "Reuters", url: "https://reuters.com/a" },
      { title: "sec.gov", url: "https://www.sec.gov/f.htm" },
    ]);
  });

  it("finds none in words without links", () => {
    expect(listSources("Margins fell.")).toEqual([]);
  });

  it("writes them as one cell, with the version they were found for", () => {
    const cell = writeSourcesCell(
      [{ title: "Reuters", url: "https://reuters.com/a" }],
      2,
      "2026-12-09"
    );
    expect(cell).toEqual({
      type: "markdown",
      title: "Found for v2 · 2026-12-09",
      content: "- [Reuters](https://reuters.com/a)",
    });
  });
});
