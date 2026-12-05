import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import {
  readPage,
  type BrowserKeys,
  type ReadPage,
} from "../../lib/browserbase";
import { logger } from "../../lib/log";

export const BROWSER_TOOL = "browser_read";

const log = logger("browser");

const readTool = (keys: BrowserKeys, read: ReadPage) =>
  createTool({
    id: BROWSER_TOOL,
    description:
      "Read one public web page in a real browser and get its text. Slow and costly: use it only when reading the page the usual way gave nothing useful.",
    inputSchema: z.object({ url: z.url({ protocol: /^https?$/ }) }),
    execute: async ({ url }) => {
      try {
        return await read(keys, url);
      } catch {
        // The error is not logged: it can carry the browser's address, which has the key in it
        log.warn("The browser could not read a page", {});
        return "The browser could not read that page. Say so, and don't guess what it says.";
      }
    },
  });

/// The browser tool, or none when there are no keys for it. A test passes its own `read`.
export function createBrowserTools(
  keys: BrowserKeys | undefined,
  read: ReadPage = readPage
): Record<string, ReturnType<typeof readTool>> {
  if (!keys) return {};

  return { [BROWSER_TOOL]: readTool(keys, read) };
}
