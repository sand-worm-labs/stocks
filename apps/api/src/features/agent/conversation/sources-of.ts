// The pages a note cites, so each is kept in the strategy's Sources notebook, which belongs to no version and only grows

export type Source = { title: string; url: string };

const MARKDOWN_LINK = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)/g;
const BARE_LINK = /(?<![(\w])(https?:\/\/[^\s)\]>"]+)/g;
// A sentence's own full stop or comma is not part of the address
const TRAILING = /[.,;:!?]+$/;

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/// Every page a note links to, once each, in the order they first appear. A link written as [title](url) keeps its title; a bare one is
/// named by its site.
export function listSources(note: string): Source[] {
  const named = [...note.matchAll(MARKDOWN_LINK)].map(([, title, url]) => ({
    title: title!.trim(),
    url: url!,
  }));
  const withoutNamed = note.replace(MARKDOWN_LINK, "");
  const bare = [...withoutNamed.matchAll(BARE_LINK)].map(([, found]) => {
    const url = found!.replace(TRAILING, "");
    return { title: hostOf(url), url };
  });
  const seen = new Set<string>();
  return [...named, ...bare].filter(({ url }) => {
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

/// The cell that keeps them: one line each, with the version and day they were found for
export function writeSourcesCell(
  sources: Source[],
  version: number,
  day: string
) {
  const lines = sources.map(({ title, url }) => `- [${title}](${url})`);
  return {
    type: "markdown" as const,
    title: `Found for v${version} · ${day}`,
    content: lines.join("\n"),
  };
}
