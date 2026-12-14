import type { Headline } from "@/infrastructure/datasource/datasource.types";

// Reads the two kinds of news feed, RSS and Atom, far enough to get each entry's headline, link and day

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

const decoded = (text: string) =>
  text.replace(/&(#x?)?(\w+);/g, (whole, mark: string, code: string) => {
    if (!mark) return ENTITIES[code] ?? whole;
    const radix = mark === "#x" ? 16 : 10;
    return String.fromCodePoint(parseInt(code, radix));
  });

const plain = (text: string) => {
  const unwrapped = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  return decoded(unwrapped).replace(/\s+/g, " ").trim();
};

function tagText(entry: string, tag: string) {
  const found = entry.match(
    new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`)
  );
  return found ? plain(found[1]!) : undefined;
}

// RSS holds the address inside the link tag; Atom holds it in the tag's href
const linkOf = (entry: string) =>
  tagText(entry, "link") ?? entry.match(/<link[^>]*?\shref="([^"]+)"/)?.[1];

function dayOf(entry: string) {
  const written =
    tagText(entry, "pubDate") ??
    tagText(entry, "published") ??
    tagText(entry, "updated");
  const at = Date.parse(written ?? "");
  return Number.isNaN(at) ? undefined : new Date(at).toISOString().slice(0, 10);
}

export function readFeed(xml: string): Headline[] {
  const entries = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) ?? [];
  return entries.flatMap(entry => {
    const title = tagText(entry, "title");
    const url = linkOf(entry);
    const date = dayOf(entry);
    if (!title || !url?.startsWith("https://") || !date) return [];
    return [{ title, url, date }];
  });
}
