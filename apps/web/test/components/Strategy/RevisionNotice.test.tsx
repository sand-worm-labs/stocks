import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RevisionNotice } from "@/components/Strategy/RevisionNotice";
import type { BasedOn } from "@/types/store";

const basedOn = (extra: Partial<BasedOn> = {}): BasedOn => ({
  id: "steady-t1",
  name: "Steady leaders",
  number: 2,
  changes: [
    { kind: "remove", symbol: "TSLAc" },
    { kind: "add", symbol: "AMDc" },
  ],
  afterResults: true,
  ...extra,
});

describe("the note on a strategy that was made from another", () => {
  it("says which strategy it is a version of, links to it, and what was changed", () => {
    render(<RevisionNotice basedOn={basedOn()} />);

    expect(
      screen.getByRole("heading", { name: /Version 2 of Steady leaders/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Steady leaders" })
    ).toHaveAttribute("href", "/strategies/steady-t1");
    expect(screen.getByText(/removed TSLAc · added AMDc/)).toBeInTheDocument();
  });

  it("says a change made after seeing results is partly hindsight, so it is not found out from a better number", () => {
    render(<RevisionNotice basedOn={basedOn()} />);
    expect(screen.getByText(/partly hindsight/)).toBeInTheDocument();
  });

  it("does not call a plain re-run hindsight", () => {
    render(
      <RevisionNotice basedOn={basedOn({ changes: [], afterResults: false })} />
    );
    expect(
      screen.getByText(/tested again on today's prices/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/hindsight/)).not.toBeInTheDocument();
  });
});
