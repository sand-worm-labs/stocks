import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useRefreshWhenDone } from "@/hooks/use-refresh-when-done";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const watch = () =>
  renderHook(({ isWorking }) => useRefreshWhenDone(isWorking), {
    initialProps: { isWorking: false },
  });

describe("useRefreshWhenDone", () => {
  beforeEach(() => refresh.mockClear());

  it("asks for the page again once the work ends", () => {
    const { rerender } = watch();

    rerender({ isWorking: true });
    expect(refresh).not.toHaveBeenCalled();
    rerender({ isWorking: false });

    expect(refresh).toHaveBeenCalledOnce();
  });

  it("leaves the page alone when nothing was worked on", () => {
    const { rerender } = watch();

    rerender({ isWorking: false });

    expect(refresh).not.toHaveBeenCalled();
  });
});
