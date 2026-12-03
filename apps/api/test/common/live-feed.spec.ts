import { LiveFeed } from "@/common/live-feed";

const all = async <Item>(items: AsyncIterable<Item>) => {
  const read: Item[] = [];
  for await (const item of items) read.push(item);
  return read;
};

describe("a live feed", () => {
  it("gives a reader everything from the start, then what arrives, until it ends", async () => {
    const feed = new LiveFeed<number>();
    feed.push(1);
    const reading = all(feed.read());
    feed.push(2);
    feed.push(3);
    feed.end();
    expect(await reading).toEqual([1, 2, 3]);
  });

  it("gives a reader who comes late the same from the start", async () => {
    const feed = new LiveFeed<string>();
    feed.push("a");
    feed.push("b");
    feed.end();
    expect(await all(feed.read())).toEqual(["a", "b"]);
  });

  it("stops only the reader who leaves", async () => {
    const feed = new LiveFeed<number>();
    const left = new AbortController();
    const leaving = all(feed.read(left.signal));
    const staying = all(feed.read());
    feed.push(1);
    left.abort();
    feed.push(2);
    feed.end();
    expect(await leaving).not.toContain(2);
    expect(await staying).toEqual([1, 2]);
  });

  it("takes nothing after it ends", async () => {
    const feed = new LiveFeed<number>();
    feed.end();
    feed.push(1);
    expect(await all(feed.read())).toEqual([]);
    expect(feed.ended).toBe(true);
  });
});
