import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ResearchSources } from "@/components/Research/ResearchSources";

describe("the research sources", () => {
  it("lists each page once", () => {
    const url = "https://www.example.com/robots";
    render(
      <ResearchSources
        findings={[
          { text: "Orders rose.", url },
          { text: "Margins fell.", url },
        ]}
      />
    );

    expect(screen.getAllByRole("link", { name: /example\.com/ })).toHaveLength(
      1
    );
  });
});
