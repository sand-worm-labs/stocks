import type { Headline } from "@/infrastructure/datasource/datasource.types";

// Which of the headlines a source gave are worth keeping

// Headlines older than this are dropped
export const KEPT_DAYS = 30;

const DAY_MS = 24 * 60 * 60_000;

export const oldestKeptDay = (now: number) =>
  new Date(now - KEPT_DAYS * DAY_MS).toISOString().slice(0, 10);

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Law firms advertise for clients after a share falls, naming the company. That is an advert, not news that something happened.
const ADVERT =
  /\b(lead plaintiff|law firm|opportunity to lead|securities fraud lawsuit|class action lawsuit|investors? (with losses|who lost|counsel)|(investor|deadline) alert)\b/i;

// A name as a headline would write it, always with a capital: "intel" in the middle of a sentence is not the company Intel
const written = (name: string) => [
  name,
  name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(),
  name.toUpperCase(),
];

/// The headlines that name the company and aren't adverts. A search also matches the body of an article, where the company may only be
/// mentioned in passing.
export function naming(headlines: Headline[], names: string[]) {
  const forms = names.flatMap(written).map(escaped);
  const named = new RegExp(`\\b(${forms.join("|")})\\b`);
  return headlines.filter(
    ({ title }) => named.test(title) && !ADVERT.test(title)
  );
}

// One story is carried by many sites, often with the site's name added at the end
export const sameStoryKey = (title: string) =>
  title
    .replace(/\s+[-|–—]\s+[^-|–—]{1,40}$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/// The ones that are new: recent enough, and not a story or a link already held
export function unseen(
  found: Headline[],
  held: { title: string; url: string }[],
  now: number
) {
  const oldest = oldestKeptDay(now);
  const stories = new Set(held.map(({ title }) => sameStoryKey(title)));
  const links = new Set(held.map(({ url }) => url));
  return found.filter(({ title, url, date }) => {
    const story = sameStoryKey(title);
    if (date < oldest || stories.has(story) || links.has(url)) return false;
    stories.add(story);
    links.add(url);
    return true;
  });
}
