import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BriefInput } from "@/components/Brief/BriefInput";
import { keepPendingBrief, readPendingBrief } from "@/lib/brief/pending";

const start = vi.fn();
const starting = vi.hoisted(() => ({ busy: false }));
vi.mock("@/components/Brief/useStartStrategy", () => ({
  useStartStrategy: () => ({ start, busy: starting.busy }),
}));
vi.mock("@/components/Agent/AgentModelSelect", () => ({
  AgentModelSelect: () => null,
}));
vi.mock("@/components/PromptBox/PromptBox", () => ({
  PromptBox: () => null,
}));

const IDEA = "Chip makers for five years";

const renderBox = (isSignedIn: boolean) => {
  const onChange = vi.fn();
  render(
    <BriefInput
      value=""
      onChange={onChange}
      canContinue={false}
      actionLabel="Continue"
      isSignedIn={isSignedIn}
    />
  );
  return onChange;
};

describe("an idea sent before signing in", () => {
  beforeEach(() => {
    sessionStorage.clear();
    start.mockClear();
    keepPendingBrief(IDEA);
  });

  it("is sent once they are in", async () => {
    renderBox(true);

    await waitFor(() => expect(start).toHaveBeenCalledWith(IDEA));
    expect(start).toHaveBeenCalledTimes(1);
    expect(readPendingBrief()).toBeNull();
  });

  it("is only put back in the box while they are still signed out", async () => {
    const onChange = renderBox(false);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(IDEA));
    expect(start).not.toHaveBeenCalled();
    expect(readPendingBrief()).toBe(IDEA);
  });
});

describe("while a strategy is being started", () => {
  beforeEach(() => sessionStorage.clear());

  it("says so, which is what turns the ring round the robot", () => {
    starting.busy = true;
    renderBox(true);

    expect(document.querySelector("[data-starting=true]")).not.toBeNull();
    starting.busy = false;
  });
});
