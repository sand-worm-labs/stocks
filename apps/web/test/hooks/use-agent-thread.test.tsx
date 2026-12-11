import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAgentThread } from "@/hooks/use-agent-thread";
import * as client from "@/lib/agent/client";
import type { AgentMessage } from "@/types/agent";

vi.mock("@/lib/agent/client");

const say = (
  id: string,
  from: AgentMessage["from"],
  text: string
): AgentMessage => ({ id, from, blocks: [{ type: "text", text }] });
const step = (status: "pending" | "done"): AgentMessage => ({
  id: "step",
  from: "agent",
  blocks: [
    {
      type: "proposal",
      id: "step",
      title: "Add 50.00 USDC",
      rows: [],
      status,
      confirmLabel: "Add 50.00 USDC",
    },
  ],
});

const api = vi.mocked(client);

beforeEach(() => {
  vi.resetAllMocks();
  api.loadThread.mockResolvedValue({
    messages: [say("m1", "user", "My idea"), say("m2", "agent", "Started")],
    suggestions: ["How is it doing?"],
  });
});

describe("the conversation about a strategy", () => {
  it("is loaded for that strategy when the page opens", async () => {
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    expect(result.current.state).toBe("loading");

    await waitFor(() => expect(result.current.state).toBe("ready"));
    expect(api.loadThread).toHaveBeenCalledWith("strategy-1");
    expect(result.current.messages.map(({ id }) => id)).toEqual(["m1", "m2"]);
    expect(result.current.suggestions).toEqual(["How is it doing?"]);
  });

  it("says so when it can't be loaded, and loads when asked to try again", async () => {
    api.loadThread.mockRejectedValueOnce(new Error("down"));
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("failed"));

    await act(() => result.current.retry());
    expect(result.current.state).toBe("ready");
    expect(result.current.messages).toHaveLength(2);
  });

  it("says when the AI credit is used up, until the person has read it", async () => {
    api.sendMessage.mockResolvedValue({
      messages: [],
      superseded: [],
      isOutOfCredit: true,
    });
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("ready"));
    expect(result.current.isOutOfCredit).toBe(false);

    await act(() => result.current.send("Add 50"));
    expect(result.current.isOutOfCredit).toBe(true);

    act(() => result.current.closeOutOfCredit());
    expect(result.current.isOutOfCredit).toBe(false);
  });

  it("takes away an edited message and all after it, and sends the new words in its place", async () => {
    api.sendMessage.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("ready"));

    act(() => void result.current.edit("m1", "A better idea"));

    expect(result.current.messages).toMatchObject([
      { blocks: [{ text: "A better idea" }] },
    ]);
    expect(api.sendMessage).toHaveBeenCalledWith(
      "strategy-1",
      "A better idea",
      expect.any(String),
      "m1"
    );
  });

  it("shows what was there again when an edit does not get through", async () => {
    api.sendMessage.mockRejectedValue(new Error("It broke"));
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("ready"));

    await act(() => result.current.edit("m1", "A better idea"));

    const ids = result.current.messages.map(({ id }) => id);
    expect(ids.slice(0, 2)).toEqual(["m1", "m2"]);
    expect(ids).toHaveLength(4);
  });

  it("tells the person when the agent could not answer, and keeps what they said", async () => {
    api.sendMessage.mockRejectedValue(new Error("It broke"));
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("ready"));

    await act(() => result.current.send("Add 50"));
    const [asked, answered] = result.current.messages.slice(-2);
    expect(asked).toMatchObject({ blocks: [{ text: "Add 50" }] });
    expect(answered).toMatchObject({
      blocks: [{ type: "error", text: "I couldn't answer that. It broke" }],
    });
    expect(result.current.thinking).toBe(false);
  });

  it("shows a step as working while it is confirmed, then as the API says it is", async () => {
    api.loadThread.mockResolvedValue({
      messages: [step("pending")],
      suggestions: [],
    });
    let confirmed: (
      value: Awaited<ReturnType<typeof client.decideStep>>
    ) => void = () => {};
    api.decideStep.mockReturnValue(
      new Promise(resolve => (confirmed = resolve))
    );
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("ready"));

    act(() => void result.current.decide("step", "confirm"));
    expect(result.current.messages[0]?.blocks[0]).toMatchObject({
      status: "working",
    });

    // The conversation is read again once it is done, for what can be said next
    const after = [step("done"), say("k1", "agent", "Added 50.00 USDC")];
    api.loadThread.mockResolvedValue({
      messages: after,
      suggestions: ["What do I hold?"],
    });
    await act(async () => confirmed({ messages: after }));
    await waitFor(() =>
      expect(result.current.suggestions).toEqual(["What do I hold?"])
    );
    expect(api.decideStep).toHaveBeenCalledWith(
      "strategy-1",
      "step",
      "confirm"
    );
    expect(result.current.messages.map(({ id }) => id)).toEqual(["step", "k1"]);
    expect(result.current.messages[0]?.blocks[0]).toMatchObject({
      status: "done",
    });
  });

  it("shows a step as failed, and says why, when the confirm can't be made", async () => {
    api.loadThread.mockResolvedValue({
      messages: [step("pending")],
      suggestions: [],
    });
    api.decideStep.mockRejectedValue(new Error("Offline"));
    const { result } = renderHook(() => useAgentThread("strategy-1"));
    await waitFor(() => expect(result.current.state).toBe("ready"));

    await act(() => result.current.decide("step", "confirm"));
    expect(result.current.messages[0]?.blocks[0]).toMatchObject({
      status: "failed",
    });
    expect(result.current.messages.at(-1)).toMatchObject({
      from: "agent",
      blocks: [{ type: "error", text: "Offline" }],
    });
  });

  describe("while a message is being answered", () => {
    type Sent = Awaited<ReturnType<typeof client.sendMessage>>;
    // Each send is left unanswered until the test answers it
    let answers: ((sent: Sent) => void)[] = [];
    const answerNext = () =>
      act(async () => answers.shift()?.({ messages: [], superseded: [] }));
    const asked = () => api.sendMessage.mock.calls.map(([, text]) => text);

    async function startedWithThree() {
      answers = [];
      api.sendMessage.mockImplementation(
        () => new Promise(resolve => answers.push(resolve))
      );
      api.stopAnswer.mockResolvedValue({ stopped: true });
      const { result } = renderHook(() => useAgentThread("strategy-1"));
      await waitFor(() => expect(result.current.state).toBe("ready"));
      act(() => {
        void result.current.send("GOOGL");
        void result.current.send("SPCX");
        void result.current.send("ORCL");
      });
      return result;
    }

    const waiting = (result: Awaited<ReturnType<typeof startedWithThree>>) =>
      result.current.queued.map(({ text }) => text);

    it("keeps the next ones waiting, then sends them as one message", async () => {
      const result = await startedWithThree();
      expect(asked()).toEqual(["GOOGL"]);
      expect(waiting(result)).toEqual(["SPCX", "ORCL"]);

      await answerNext();
      await waitFor(() => expect(asked()).toEqual(["GOOGL", "SPCX\n\nORCL"]));
      expect(waiting(result)).toEqual([]);
      expect(result.current.thinking).toBe(true);

      await answerNext();
      await waitFor(() => expect(result.current.thinking).toBe(false));
      expect(asked()).toHaveLength(2);
    });

    it("goes on to the next when one can't be answered", async () => {
      api.sendMessage.mockRejectedValueOnce(new Error("It broke"));
      api.sendMessage.mockResolvedValue({ messages: [], superseded: [] });
      const { result } = renderHook(() => useAgentThread("strategy-1"));
      await waitFor(() => expect(result.current.state).toBe("ready"));

      await act(async () => {
        const first = result.current.send("GOOGL");
        void result.current.send("SPCX");
        await first;
      });

      expect(asked()).toEqual(["GOOGL", "SPCX"]);
    });

    it("leaves out one that is taken off the queue", async () => {
      const result = await startedWithThree();
      const [spcx] = result.current.queued;

      act(() => result.current.unqueue(spcx!.id));
      await answerNext();

      await waitFor(() => expect(asked()).toEqual(["GOOGL", "ORCL"]));
    });

    it("drops what is waiting when stopped", async () => {
      const result = await startedWithThree();

      act(() => result.current.stop());
      await answerNext();

      await waitFor(() => expect(result.current.thinking).toBe(false));
      expect(waiting(result)).toEqual([]);
      expect(asked()).toEqual(["GOOGL"]);
    });
  });

  describe("while Sandworm's agent is at work", () => {
    const run = (status: "running" | "done"): AgentMessage => ({
      id: "run",
      from: "agent",
      blocks: [
        {
          type: "sandworm-run",
          status,
          notebookUrl: "https://app.sandwormlab.xyz/n",
          parts: [
            { type: "text", text: status === "done" ? "Finished" : "Working" },
          ],
        },
      ],
    });

    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it("looks at the conversation again every few seconds, so what the agent does shows as it happens, and slows down when it is done", async () => {
      api.loadThread.mockResolvedValue({
        messages: [run("running")],
        suggestions: [],
      });
      const { result } = renderHook(() => useAgentThread("strategy-1"));
      await waitFor(() => expect(result.current.state).toBe("ready"));
      const first = api.loadThread.mock.calls.length;

      api.loadThread.mockResolvedValue({
        messages: [run("done")],
        suggestions: [],
      });
      await act(async () => void (await vi.advanceTimersByTimeAsync(3100)));
      expect(api.loadThread.mock.calls.length).toBeGreaterThan(first);
      await waitFor(() =>
        expect(result.current.messages[0]?.blocks[0]).toMatchObject({
          status: "done",
          parts: [{ text: "Finished" }],
        })
      );

      const settled = api.loadThread.mock.calls.length;
      await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
      expect(api.loadThread.mock.calls.length).toBe(settled + 2);
    });

    it("still looks now and then when nothing is at work, so what an outside agent adds shows", async () => {
      api.loadThread.mockResolvedValue({
        messages: [run("done")],
        suggestions: [],
      });
      const { result } = renderHook(() => useAgentThread("strategy-1"));
      await waitFor(() => expect(result.current.state).toBe("ready"));

      api.loadThread.mockResolvedValue({
        messages: [run("done"), say("m9", "agent", "Added from outside")],
        suggestions: [],
      });
      await act(async () => void (await vi.advanceTimersByTimeAsync(5100)));

      await waitFor(() => expect(result.current.messages).toHaveLength(2));
    });
  });
});
