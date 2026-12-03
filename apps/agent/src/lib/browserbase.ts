import { Browserbase } from "@browserbasehq/sdk";
import { chromium } from "playwright-core";

import {
  BROWSER_PAGE_TIMEOUT_MS,
  BROWSER_SESSION_SECONDS,
  BROWSER_TEXT_CHARS,
} from "../constants";

// Reading a page in a real browser (Browserbase's, not one on this machine), for pages that plain reading gets nothing from.
// It only reads: no clicking or typing, since a page's own words could talk a model into either.

export type BrowserKeys = { apiKey: string; projectId: string };

export type ReadPage = (keys: BrowserKeys, url: string) => Promise<string>;

/// The text of one page. Each read has a browser of its own, closed straight after: nobody sees another person's pages, and no
/// browser is left open to be billed.
export const readPage: ReadPage = async ({ apiKey, projectId }, url) => {
  const browserbase = new Browserbase({ apiKey });
  // Browserbase ends the session itself after this many seconds, should closing it ever fail
  const session = await browserbase.sessions.create({
    projectId,
    api_timeout: BROWSER_SESSION_SECONDS,
  });
  const browser = await chromium.connectOverCDP(session.connectUrl);
  try {
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(url, { timeout: BROWSER_PAGE_TIMEOUT_MS });
    const text = await page.innerText("body");
    // A long page would cost more in model credit than it is worth
    return text.slice(0, BROWSER_TEXT_CHARS);
  } finally {
    await browser.close();
  }
};
