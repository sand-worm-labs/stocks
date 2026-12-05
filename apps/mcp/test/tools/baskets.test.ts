import { describe, expect, it } from "vitest";

import { connect, fakeApi } from "../testing/connect";

describe("the basket tools", () => {
  it("send a basket to the app as it was given", async () => {
    const api = fakeApi();
    const client = await connect(api);
    const basket = {
      name: "Chips",
      symbol: "CHIP",
      visibility: "private",
      weighting: "equal",
      stocks: [{ symbol: "NVDA" }],
    };
    await client.callTool({
      name: "update_basket",
      arguments: { basketId: "b1", ...basket },
    });
    expect(api.put).toHaveBeenCalledWith("/baskets/b1", basket);
  });
});
