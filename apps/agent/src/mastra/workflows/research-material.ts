import { MAX_CHECKED_CHARS, MAX_RESEARCH_PAGES } from "../../constants";

// What of the searches is put before the judge and the agent. One search's answer is its pages, best first.

// A page found twice is the same by its title and address, which are its first two lines
const nameOf = (page: string) => page.split("\n").slice(0, 2).join("\n");

// The best page of every search, then the second best of every search, so no search is left out for coming later
function orderByRank(answers: string[][]) {
  const longest = Math.max(0, ...answers.map(pages => pages.length));
  const ranks = Array.from({ length: longest }, (_, rank) => rank);
  return ranks.flatMap(rank => answers.flatMap(pages => pages[rank] ?? []));
}

export function pagesOf(answers: string[][]) {
  const ordered = orderByRank(answers);
  const named = new Map<string, string>();
  for (const page of ordered)
    if (!named.has(nameOf(page))) named.set(nameOf(page), page);
  return [...named.values()].slice(0, MAX_RESEARCH_PAGES);
}

// Every page gets a share of the room, so one long page can't push the rest out
export function materialOf(answers: string[][]) {
  const pages = pagesOf(answers);
  const share = Math.floor(MAX_CHECKED_CHARS / Math.max(pages.length, 1));
  return pages.map(page => page.slice(0, share)).join("\n\n---\n\n");
}
