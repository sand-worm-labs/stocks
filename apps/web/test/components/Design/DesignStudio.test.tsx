import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DesignStudio } from "@/components/Design/DesignStudio";
import { initialDesign } from "@/lib/design/state";

vi.mock("next/font/local", () => ({ default: () => ({ className: "" }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/strategies/s1",
}));
vi.mock("@/hooks/use-design", () => ({
  useDesign: () => ({
    design: initialDesign,
    retry: () => {},
    stop: () => {},
  }),
}));

describe("a strategy being designed", () => {
  // The test page can't scroll, and the agent's panel keeps its newest step in view
  beforeAll(() => {
    Element.prototype.scrollTo = () => {};
  });

  it("opens on the full workspace, with nothing to run or trade yet", () => {
    render(<DesignStudio id="s1" name="Quantum" brief="Include Quantum" />);

    for (const name of ["Strategies", "Chat", "Studio"])
      screen.getByRole("region", { name });
    expect(screen.getByRole("button", { name: "Run backtest" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Review and trade" })
    ).toBeDisabled();
  });
});
