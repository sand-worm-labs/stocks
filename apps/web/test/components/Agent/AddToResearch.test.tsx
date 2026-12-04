import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AddToResearch } from "@/components/Agent/AddToResearch";

const NOTE = "Orders rose ([a.com](https://a.com/x)).";
const button = () => screen.getByRole("button");

describe("adding an answer to the research", () => {
  it("keeps it as written and says it is in", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddToResearch note={NOTE} onAdd={onAdd} />);

    fireEvent.click(screen.getByRole("button", { name: "Add to research" }));

    expect(onAdd).toHaveBeenCalledWith(NOTE);
    expect(await screen.findByText("Added to research")).toBeInTheDocument();
    expect(button()).toBeDisabled();
  });

  it("says why it couldn't, and can be tried again", async () => {
    const onAdd = vi.fn().mockRejectedValue(new Error("Connect Sandworm"));
    render(<AddToResearch note={NOTE} onAdd={onAdd} />);

    fireEvent.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Connect Sandworm"
    );
    expect(button()).toBeEnabled();
  });
});
