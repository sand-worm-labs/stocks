import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OutOfCreditDialog } from "@/components/Agent/OutOfCreditDialog";

describe("the out of AI credit popup", () => {
  it("says so, and closes when the person has read it", () => {
    const onClose = vi.fn();
    render(<OutOfCreditDialog open onClose={onClose} />);
    expect(screen.getByRole("dialog").textContent).toContain(
      "You're out of AI credit"
    );

    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(onClose).toHaveBeenCalled();
  });

  it("sends the person to Discord to claim more credit", () => {
    render(<OutOfCreditDialog open onClose={vi.fn()} />);

    const link = screen.getByRole("link", { name: /Join Discord/ });

    expect(link.getAttribute("href")).toBe("https://discord.gg/pftQtpcjK2");
  });

  it("is not there until the credit is used up", () => {
    render(<OutOfCreditDialog open={false} onClose={vi.fn()} />);

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
