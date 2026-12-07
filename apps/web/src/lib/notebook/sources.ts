import type { AgentBlock, AgentMessage } from "@/types/agent";
import type { Finding } from "@/types/design";

import { listFindings } from "./findings";
import { isNotebookLink } from "./links";
import type { NotebookOutput, NotebookTile, NotebookView } from "./view";

// A markdown link or a bare one, as the chat draws them
const LINK =
  /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?*`'"\]])/g;
// What is written as code is an address to use, and a picture is not a page that was read
const NOT_READ = /```[\s\S]*?```|`[^`\n]*`|!\[[^\]\n]*\]\([^)\n]*\)/g;
// In a cell drawn as a page only its links count: the rest of its addresses are what draws it
const ANCHOR = /<a\s[^>]*href="(https?:\/\/[^"]+)"[^>]*>([^<]*)</g;
const LIST_MARK = /^\s*([-*•]|\d+[.)]|#{1,6})\s+/;
const OWN_HOSTS = ["localhost", "127.0.0.1"];

// The notebook and the app itself are where the answer is kept, not where it came from
export function isOutsidePage(url: string) {
  if (!URL.canParse(url)) return false;
  const { hostname } = new URL(url);
  return !OWN_HOSTS.includes(hostname) && !isNotebookLink(url);
}

// What a line says once its addresses are taken out of it. A link's own words stay, as they may be the page's title.
const toPlainWords = (line: string) =>
  line
    .replace(LINK, (_link, label?: string) => label ?? "")
    .replace(LIST_MARK, "")
    .replaceAll("**", "")
    .replace(/\(\s*(source)?\s*\)/gi, "")
    .replace(/\s+([.,;])/g, "$1")
    .replace(/[\s:–—-]+$/, "")
    .trim()
    // "Source" under a paragraph says nothing: the paragraph is what the page was given for
    .replace(/^sources?$/i, "");

// Each link of a text with the sentence it was given for: its own line, or the one before when the link stands alone
function findLinks(text: string): Finding[] {
  const lines = text.replace(NOT_READ, "").split("\n");
  let said = "";
  return lines.flatMap(line => {
    said = toPlainWords(line) || said;
    return [...line.matchAll(LINK)].map(match => ({
      text: said,
      url: (match[2] ?? match[3])!,
    }));
  });
}

// What an agent answered in words, whether it was our agent or Sandworm's
const listAnswerTexts = (block: AgentBlock) => {
  if (block.type === "text") return [block.text];
  if (block.type !== "sandworm-run") return [];
  return block.parts.flatMap(part => (part.type === "text" ? [part.text] : []));
};

// The links of one thing a notebook cell shows
function findOutputLinks(output: NotebookOutput): Finding[] {
  if (output.type === "markdown" || output.type === "text")
    return findLinks(output.text);
  if (output.type === "table")
    return output.rows.flatMap(row => findLinks(row.map(String).join(" ")));
  if (output.type !== "html") return [];
  return [...output.html.matchAll(ANCHOR)].map(([, url, label]) => ({
    text: label!.trim(),
    url: url!,
  }));
}

const findTileLinks = (tile: NotebookTile) =>
  tile.kind === "cell" ? tile.outputs.flatMap(findOutputLinks) : [];

/// The outside pages one message of the agent's links to in its own words
export const listAnswerPages = ({ blocks }: AgentMessage): Finding[] =>
  blocks
    .flatMap(listAnswerTexts)
    .flatMap(findLinks)
    .filter(({ url }) => isOutsidePage(url));

/// The sources a research result was handed in with, those that have a page to open
export const toSavedSources = (
  sources: { title: string; url?: string }[]
): Finding[] =>
  sources.flatMap(({ title, url }) => (url ? [{ text: title, url }] : []));

/// Every outside page the research rests on, once each: what it found, then the pages linked in an agent's answer or in the notebook,
/// then those saved with its result
export function listSources(
  messages: AgentMessage[],
  view?: NotebookView,
  saved: Finding[] = []
): Finding[] {
  const findings = listFindings(messages);
  const known = new Set(findings.map(({ url }) => url));
  const answered = messages
    .filter(({ from }) => from === "agent")
    .flatMap(({ blocks }) => blocks.flatMap(listAnswerTexts))
    .flatMap(findLinks);
  // The dashboard can hold cells the notebook doesn't show, so both are read
  const tiles = view ? [...view.notebook, ...view.dashboard] : [];
  const written = tiles.flatMap(findTileLinks);
  const linked = [...answered, ...written, ...saved].filter(({ url }) => {
    if (known.has(url) || !isOutsidePage(url)) return false;
    known.add(url);
    return true;
  });
  return [...findings, ...linked];
}
