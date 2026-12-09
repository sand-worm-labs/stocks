// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { CHAPTERS, TOUR_STEPS } from "@/components/Tour/steps";
import { ROUTES } from "@/config/routes";
import { HEADER_TABS } from "@/constants/navigation";

const SRC = join(process.cwd(), "src");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
const source = walk(SRC)
  .filter(file => /\.(tsx|ts)$/.test(file) && !/\.test\.|\/Tour\//.test(file))
  .map(file => readFileSync(file, "utf8"))
  .join("\n");

describe("the tour", () => {
  it("opens on a centred welcome and ends on a way into the app", () => {
    expect(TOUR_STEPS[0]).toMatchObject({ id: "welcome", mark: true });
    expect(TOUR_STEPS[0]?.target).toBeUndefined();
    expect(TOUR_STEPS.at(-1)?.action?.href).toBe("/strategies/new/brief");
  });

  it("has a title and a line for every step, and no step twice", () => {
    for (const { id, title, text } of TOUR_STEPS) {
      expect(title, id).not.toBe("");
      expect(text, id).not.toBe("");
    }
    expect(new Set(TOUR_STEPS.map(({ id }) => id)).size).toBe(
      TOUR_STEPS.length
    );
  });

  it("goes through its chapters in order, every chapter having a step", () => {
    const chapters = TOUR_STEPS.map(({ chapter }) => chapter);
    expect(chapters).toEqual([...chapters].sort((a, b) => a - b));
    expect(new Set(chapters)).toEqual(new Set(CHAPTERS.map((_, i) => i)));
  });

  it("points only at tabs the navigation has, and at names the pages really carry", () => {
    const tabs = new Set(HEADER_TABS.map(route => `nav-${route}`));
    for (const { id, target } of TOUR_STEPS) {
      if (!target) continue;
      if (target.startsWith("nav-")) expect(tabs.has(target), id).toBe(true);
      else
        expect(
          source.includes(`tour="${target}"`),
          `${id} points at ${target}`
        ).toBe(true);
    }
  });

  it("has ten steps", () => {
    expect(TOUR_STEPS).toHaveLength(10);
  });

  // A new account has no strategy, so a step that opened one would land on a page that isn't there
  it("opens only pages every account has", () => {
    const known: string[] = [
      ROUTES.home.path,
      ROUTES.portfolios.path,
      ROUTES.brief.path,
      ROUTES.stockPicker.path,
      ROUTES.activity.path,
      ROUTES.markets.path,
    ];
    for (const { id, route } of TOUR_STEPS) {
      if (route) expect(known, id).toContain(route);
    }
  });
});
