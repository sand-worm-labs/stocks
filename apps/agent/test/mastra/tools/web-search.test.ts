import { describe, expect, it, vi } from "vitest";

import {
  createExaSearches,
  createExaTools,
} from "../../../src/mastra/tools/web-search";

type Run = { execute: (input: unknown) => Promise<unknown> };

const answering = (body: unknown, status = 200) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

const PAGE = {
  url: "https://a.com/x",
  title: "Orders",
  publishedDate: "2026-11-02T00:00:00.000Z",
  text: "Orders rose.",
};

describe("searching with Exa", () => {
  it("gives each page with its address and date, the key only in a header", async () => {
    const call = answering({ results: [PAGE] });
    const search = createExaTools("secret", call).web_search as unknown as Run;

    const found = await search.execute({ query: "orders" });

    expect(found).toBe(
      "## Orders\nhttps://a.com/x\nPublished: 2026-11-02\n\nOrders rose."
    );
    const [address, sent] = call.mock.calls[0] as [string, RequestInit];
    expect(address).toBe("https://api.exa.ai/search");
    expect(sent.headers).toMatchObject({ "x-api-key": "secret" });
    expect(sent.body).not.toContain("secret");
  });

  it("says a page couldn't be read, and says why a search failed", async () => {
    const empty = createExaTools("k", answering({ results: [] }));
    const refused = createExaTools("k", answering({ error: "no" }, 401));
    const read = empty.web_scrape_as_markdown as unknown as Run;
    const search = refused.web_search as unknown as Run;

    expect(await read.execute({ url: "https://a.com" })).toContain(
      "could not be read"
    );
    await expect(search.execute({ query: "q" })).rejects.toThrow(
      "Exa answered 401"
    );
  });
});

describe("deep search", () => {
  it("asks Exa for a deep search of the question, each page its own", async () => {
    const call = answering({ results: [PAGE] });

    const found = await createExaSearches("k", { call }).searchDeeply("How?");

    expect(found).toHaveLength(1);
    expect(found[0]).toContain("https://a.com/x");
    const [, sent] = call.mock.calls[0] as [string, RequestInit];
    expect(sent.body).toContain('"type":"deep"');
  });
});
