import { toEarlierTurns } from "@/features/agent/model-reply";

describe("what the model is told was said before", () => {
  const row = (author: "user" | "agent", ...blocks: unknown[]) =>
    ({ author, blocks }) as Parameters<typeof toEarlierTurns>[0][number];

  it("is the words of both, oldest first, with the steps and cards left out", () => {
    const turns = toEarlierTurns([
      row("user", { type: "text", text: "How is it doing?" }),
      row("agent", { type: "tool-run", steps: [] }),
      row(
        "agent",
        { type: "facts", title: "Standing", rows: [] },
        { type: "text", text: "Up 2%." }
      ),
    ]);
    expect(turns).toEqual([
      { role: "user", content: "How is it doing?" },
      { role: "assistant", content: "Up 2%." },
    ]);
  });

  it("keeps only the latest few turns", () => {
    const rows = Array.from({ length: 30 }, (_, index) =>
      row("user", { type: "text", text: `message ${index}` })
    );
    const turns = toEarlierTurns(rows);
    expect(turns).toHaveLength(12);
    expect(turns.at(-1)?.content).toBe("message 29");
  });
});
