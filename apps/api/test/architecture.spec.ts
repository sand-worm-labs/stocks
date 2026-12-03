import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "../src");
const TESTS = __dirname;
// Migrations are the one place the database is described in its own language
const MIGRATIONS = join(SRC, "infrastructure/database/migrations");

// A query written by hand: sent as text, put into an entity as a default, or handed to the query builder as a condition
const HAND_WRITTEN_SQL = new RegExp(
  [
    /\.query\(|\bRaw\(|default: \(\) =>|indexPredicate/,
    /\b(where|andWhere|orWhere|having)\(\s*["'`]/,
    // A verb alone is ordinary English, so each needs the word SQL puts with it
    /["'`]\s*(select\s[^"'`]*\sfrom|insert into|delete from|update \w+ set|truncate \w+|(create|alter|drop) (table|database|index|schema))\b/,
  ]
    .map(({ source }) => source)
    .join("|"),
  "i"
);

const sources = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const full = join(folder, name);
    if (statSync(full).isDirectory()) return sources(full);
    return name.endsWith(".ts") ? [full] : [];
  });

// Class names, dark mode variants and React belong to the web app
const SCREEN_ONLY =
  /CLASSNAME|className|\bdark:[a-z]|\b(text|bg)-(ink|emerald|red|amber)-|from ["']react/;

describe("the API", () => {
  it("holds nothing about how a screen looks", () => {
    const screens = sources(SRC)
      .filter(file => SCREEN_ONLY.test(readFileSync(file, "utf8")))
      .map(file => relative(SRC, file));
    expect(screens).toEqual([]);
  });

  it("writes no SQL outside the migrations", () => {
    const written = [...sources(SRC), ...sources(TESTS)]
      .filter(file => !file.startsWith(MIGRATIONS) && file !== __filename)
      .filter(file => HAND_WRITTEN_SQL.test(readFileSync(file, "utf8")))
      .map(file => relative(SRC, file));
    expect(written).toEqual([]);
  });
});
