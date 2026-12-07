import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadNotebookView, type NotebookView } from "@/lib/notebook/view";
import {
  type NotebookReading,
  notifyNotebookRevised,
  notifyNotebooksChanged,
  watchNotebook,
} from "@/lib/notebook/watch-notebook";

vi.mock("@/lib/notebook/view", () => ({ loadNotebookView: vi.fn() }));

const viewOf = (title: string): NotebookView => ({
  title,
  notebook: [],
  dashboard: [],
});
const load = vi.mocked(loadNotebookView);
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const ref = (documentId: string) => ({ workspaceId: "w", documentId });

beforeEach(() => {
  vi.useFakeTimers();
  load.mockReset();
  load.mockResolvedValue(viewOf("first"));
});
afterEach(() => vi.useRealTimers());

describe("watching a notebook", () => {
  it("reads once for everyone, and tells them only when it changes", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = watchNotebook(ref("a"), first);
    const stopSecond = watchNotebook(ref("a"), second);
    await wait(0);
    expect(load).toHaveBeenCalledTimes(1);

    const told = first.mock.calls.length;
    await wait(5000);
    expect(first).toHaveBeenCalledTimes(told);

    load.mockResolvedValue(viewOf("edited in Sandworm"));
    await wait(5000);
    expect(second.mock.lastCall?.[0].view.title).toBe("edited in Sandworm");

    stopFirst();
    stopSecond();
    await wait(20_000);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("does not start a read while one is still going", async () => {
    load.mockReturnValue(new Promise(() => {}));
    const stop = watchNotebook(ref("b"), vi.fn());

    await wait(30_000);

    expect(load).toHaveBeenCalledTimes(1);
    stop();
  });

  it("reads again after a change that landed during a read", async () => {
    let finish: (view: NotebookView) => void = () => {};
    load.mockReturnValueOnce(new Promise(resolve => (finish = resolve)));
    load.mockResolvedValue(viewOf("with the note"));
    const heard: NotebookReading[] = [];
    const stop = watchNotebook(ref("c"), reading => heard.push(reading));

    notifyNotebooksChanged();
    expect(heard.at(-1)?.isUpdating).toBe(true);
    finish(viewOf("too early"));
    await wait(0);

    expect(load).toHaveBeenCalledTimes(2);
    expect(heard.at(-1)).toMatchObject({
      isUpdating: false,
      view: { title: "with the note" },
    });
    stop();
  });

  it("reads at once when more has been done in it", async () => {
    const stop = watchNotebook(ref("d"), vi.fn());
    notifyNotebookRevised("d", 1);
    await wait(0);

    notifyNotebookRevised("d", 1);
    expect(load).toHaveBeenCalledTimes(1);
    notifyNotebookRevised("d", 2);
    await wait(0);

    expect(load).toHaveBeenCalledTimes(2);
    stop();
  });
});
