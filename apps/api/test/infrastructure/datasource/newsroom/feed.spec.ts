import { readFeed } from "@/infrastructure/datasource/newsroom/feed";

const rss = `<rss><channel><title>News</title>
  <item>
    <title>XBOX&#8217;s news &amp; more</title>
    <link>https://example.com/one</link>
    <pubDate>Fri, 11 Dec 2026 18:44:33 +0000</pubDate>
  </item>
  <item><title>No day</title><link>https://example.com/two</link></item>
</channel></rss>`;

const atom = `<feed><title>Newsroom</title>
  <entry>
    <updated><![CDATA[2026-12-08T14:59:21.694Z]]></updated>
    <title><![CDATA[A holiday surprise
]]></title>
    <link href="https://example.com/three"/>
    <link href="https://example.com/picture.jpg" rel="enclosure"/>
  </entry>
</feed>`;

describe("a company's news feed", () => {
  it("is read in RSS, leaving out an entry with no day", () => {
    expect(readFeed(rss)).toEqual([
      {
        title: "XBOX’s news & more",
        url: "https://example.com/one",
        date: "2026-12-11",
      },
    ]);
  });

  it("is read in Atom, taking the first link", () => {
    expect(readFeed(atom)).toEqual([
      {
        title: "A holiday surprise",
        url: "https://example.com/three",
        date: "2026-12-08",
      },
    ]);
  });

  it("is nothing when the answer is not a feed", () => {
    expect(readFeed("<html><body>Not here</body></html>")).toEqual([]);
  });
});
