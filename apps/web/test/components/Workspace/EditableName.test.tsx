import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { EditableName } from "@/components/Workspace/EditableName";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/strategies/client", () => ({
  renameStrategy: vi.fn(),
  getErrorMessage: (error: unknown) => String(error),
}));

describe("EditableName", () => {
  it("shows a name changed from somewhere else", () => {
    const { rerender } = render(
      <EditableName id="s1" name="Robotics Growth" />
    );

    rerender(<EditableName id="s1" name="oil growth" />);

    expect(screen.getByRole("heading").textContent).toBe("oil growth");
  });
});
