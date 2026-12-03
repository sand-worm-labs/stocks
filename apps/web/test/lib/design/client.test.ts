import { afterEach, describe, expect, it, vi } from "vitest";

import { followDesign } from "@/lib/design/client";

// A body that arrives in the pieces given, as a network would split it
const bodyOf = (...pieces: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces)
        controller.enqueue(new TextEncoder().encode(piece));
      controller.close();
    },
  });

const read = async (strategyId = "s1") => {
  const steps = [];
  for await (const step of followDesign(
    strategyId,
    "openrouter/auto",
    new AbortController().signal
  ))
    steps.push(step);
  return steps;
};

afterEach(() => vi.unstubAllGlobals());

describe("following a design", () => {
  it("gives each step as its line arrives, even when a line is split", async () => {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(
          bodyOf('{"type":"name","na', 'me":"Food"}\n{"type":"done"}\n')
        )
    );
    expect(await read()).toEqual([
      { type: "name", name: "Food" },
      { type: "done" },
    ]);
  });

  it("asks for the strategy's design with the model the person chose", async () => {
    const fetch = vi.fn(async () => new Response(bodyOf('{"type":"done"}\n')));
    vi.stubGlobal("fetch", fetch);
    await read("food-ab12");
    expect(fetch).toHaveBeenCalledWith(
      "/api/strategies/food-ab12/design",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ model: "openrouter/auto" }),
      })
    );
  });

  it("says what the API refused with", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "That strategy wasn't found" }, { status: 404 })
    );
    await expect(read()).rejects.toThrow("That strategy wasn't found");
  });
});
