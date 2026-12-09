import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NotFoundScreen } from "@/components/ErrorScreen/NotFoundScreen";
import { RouteError } from "@/components/ErrorScreen/RouteError";
import { ApiError } from "@/lib/strategies/client";

describe("NotFoundScreen", () => {
  it("says the page isn't there and offers the ways back", () => {
    render(<NotFoundScreen />);

    expect(
      screen.getByRole("heading", { name: "Page not found" })
    ).toBeTruthy();
    const hrefs = screen
      .getAllByRole("link")
      .map(link => link.getAttribute("href"));
    expect(hrefs).toEqual(["/", "/strategies", "/markets"]);
  });
});

describe("RouteError", () => {
  it("tries again when asked, and gives a reference for the logs, never the error's own words", () => {
    const reset = vi.fn();
    const error = Object.assign(new Error("SELECT * FROM secrets"), {
      digest: "abc123",
    });
    render(<RouteError error={error} reset={reset} />);

    expect(
      screen.getByRole("heading", { name: "Something went wrong" })
    ).toBeTruthy();
    expect(screen.getByText(/Reference: abc123/)).toBeTruthy();
    expect(screen.queryByText(/secrets/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
  });

  it("says so when the server couldn't be reached", () => {
    render(<RouteError error={new ApiError("down", 0)} reset={vi.fn()} />);

    expect(
      screen.getByRole("heading", { name: "Can't reach the server" })
    ).toBeTruthy();
  });
});
