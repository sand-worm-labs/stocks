import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadThread } from "@/lib/agent/client";
import { notifyThreadChanged, watchThread } from "@/lib/agent/watch-thread";
import { listNotebookSteps } from "@/lib/notebook/links";
import type { AgentMessage } from "@/types/agent";

vi.mock("@/lib/agent/client", () => ({ loadThread: vi.fn() }));

const DOCUMENT = "11111111-1111-1111-1111-111111111111";
const worked = (...tools: string[]): AgentMessage => ({
  id: "m1",
  from: "agent",
  blocks: [
    {
      type: "tool-run",
      notebookUrl: `https://sandworm.test/workspace/w/documents/${DOCUMENT}`,
      steps: tools.map(tool => ({
        tool,
        kind: "write",
        text: tool,
        isError: false,
      })),
    },
  ],
});

const load = vi.mocked(loadThread);
const holds = (messages: AgentMessage[]) =>
  load.mockResolvedValue({ messages, suggestions: [] });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  load.mockReset();
  holds([worked("add_cell")]);
});
afterEach(() => vi.useRealTimers());

describe("watching a strategy's conversation", () => {
  it("reads once for everyone, and tells them only when it changes", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = watchThread("s1", first);
    const stopSecond = watchThread("s1", second);
    await wait(0);
    expect(load).toHaveBeenCalledTimes(1);

    await wait(5000);
    expect(first).toHaveBeenCalledTimes(1);

    holds([worked("add_cell", "run_notebook")]);
    await wait(5000);
    expect(second).toHaveBeenCalledTimes(2);

    stopFirst();
    stopSecond();
    await wait(10_000);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("reads at once when the page says it added something", async () => {
    const stop = watchThread("s2", vi.fn());
    await wait(0);

    notifyThreadChanged();
    await wait(0);

    expect(load).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe("counting what was done in a notebook", () => {
  it("goes up with each step in it, and ignores other notebooks", () => {
    const messages = [worked("add_cell", "run_notebook")];
    const notebook = { workspaceId: "w", documentId: DOCUMENT };

    expect(listNotebookSteps(messages, notebook)).toBe(2);
    expect(
      listNotebookSteps(messages, { ...notebook, documentId: "other" })
    ).toBe(0);
  });
});
