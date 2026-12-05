import { packForIdea } from "@/features/research/idea-pack";

describe("the market for an idea", () => {
  it("says first that it isn't the whole market", () => {
    const pack = packForIdea("Grow 500 USDC with robotics", {
      stocks: [],
      categories: [],
    });
    expect(pack.notes[0]).toContain("may still be on Base");
  });
});
