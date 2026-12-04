import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ResearchSources } from "@/components/Research/ResearchSources";
import { askAgent } from "@/lib/agent/ask";

vi.mock("@/lib/agent/ask", () => ({ askAgent: vi.fn() }));

describe("the research sources", () => {
  it("lists each page once, and asks the agent to research a stock", () => {
    const url = "https://www.example.com/robots";
    render(
      <ResearchSources
        stocks={["NVDAc"]}
        findings={[
          { text: "Orders rose.", url },
          { text: "Margins fell.", url },
        ]}
      />
    );

    expect(screen.getAllByRole("link", { name: /example\.com/ })).toHaveLength(
      1
    );

    fireEvent.click(screen.getByRole("button", { name: "Research NVDAc" }));
    expect(askAgent).toHaveBeenCalledWith(
      expect.stringContaining("Research NVDAc")
    );
  });
});
