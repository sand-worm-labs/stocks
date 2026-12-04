import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NotebookCell } from "@/components/Notebook/NotebookCell";

vi.mock("next/font/local", () => ({
  default: () => ({ className: "font" }),
}));

describe("NotebookCell", () => {
  it("shows a cell that failed as one line, headed by its title", () => {
    render(
      <NotebookCell
        cell={{
          id: "a",
          kind: "cell",
          type: "python",
          title: "Key numbers",
          codeLines: 36,
          outputs: [{ type: "failed" }],
        }}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Key numbers" })
    ).toBeInTheDocument();
    expect(screen.getByText("Didn't run")).toBeInTheDocument();
    expect(screen.queryByText(/lines hidden/)).toBeNull();
  });

  it("reads words as a page, without saying the title twice", () => {
    render(
      <NotebookCell
        cell={{
          id: "b",
          kind: "cell",
          type: "markdown",
          title: "Part 1",
          outputs: [
            { type: "markdown", text: "## Part 1\n---\n*Prices* only." },
          ],
        }}
      />
    );

    expect(screen.getAllByText("Part 1")).toHaveLength(1);
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByText("Prices").tagName).toBe("EM");
  });
});
