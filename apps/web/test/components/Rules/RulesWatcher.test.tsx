import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RulesWatcher } from "@/components/Rules/RulesWatcher";
import { RULES_SAVED_EVENT } from "@/constants/rules";
import type { RuleSpec } from "@/lib/rules/spec";

const refresh = vi.fn();
const info = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({
  toast: { info: (...args: unknown[]) => info(...args) },
}));

const shown: RuleSpec[] = [{ type: "budget", amount: 500 }];
const kept = (rules: RuleSpec[]) =>
  vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({ rules: rules.map(setting => ({ setting })) })
      )
    );

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
  info.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const look = async () => {
  await vi.advanceTimersByTimeAsync(5000);
};

describe("watching the rules of a strategy still being looked over", () => {
  it("asks for the page again, and says so, when the rules were changed from somewhere else", async () => {
    vi.stubGlobal(
      "fetch",
      kept([...shown, { type: "max-weight", limit: 0.25 }])
    );
    render(<RulesWatcher id="a" rules={shown} summary={[]} />);
    await look();

    expect(info).toHaveBeenCalledWith("Your strategy was changed");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does nothing while what is kept is what is shown", async () => {
    vi.stubGlobal("fetch", kept(shown));
    render(<RulesWatcher id="a" rules={shown} summary={[]} />);
    await look();

    expect(refresh).not.toHaveBeenCalled();
  });

  it("leaves the person's own save alone, until the page has had time to ask for itself", async () => {
    vi.stubGlobal(
      "fetch",
      kept([...shown, { type: "max-weight", limit: 0.25 }])
    );
    render(<RulesWatcher id="a" rules={shown} summary={[]} />);
    window.dispatchEvent(new Event(RULES_SAVED_EVENT));
    await look();

    expect(refresh).not.toHaveBeenCalled();
  });

  it("does not look while the page is hidden", async () => {
    const fetched = kept([]);
    vi.stubGlobal("fetch", fetched);
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    render(<RulesWatcher id="a" rules={shown} summary={[]} />);
    await look();

    expect(fetched).not.toHaveBeenCalled();
  });
});
