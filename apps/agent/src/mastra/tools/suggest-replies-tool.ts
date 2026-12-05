import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import { MAX_SUGGESTION_CHARS, MAX_SUGGESTIONS } from "../../constants";

// The next things the person might say, shown as buttons under the chat. The model writes them, since only it knows where the
// conversation has got to, and writes none when there is nothing worth offering.

export const SUGGEST_TOOL = "suggest_replies";

/// What is fit to be a button: trimmed, said once, not a paragraph, and no more than there is room for
export function cleanSuggestions(written: string[]) {
  const trimmed = written.map(each => each.trim());
  const usable = trimmed.filter(
    each => each.length > 0 && each.length <= MAX_SUGGESTION_CHARS
  );
  return [...new Set(usable)].slice(0, MAX_SUGGESTIONS);
}

/// The tool one answer is given, filling `offered`. Called again, the later list replaces the earlier.
export function createSuggestionsTool(offered: string[]) {
  return createTool({
    id: SUGGEST_TOOL,
    description:
      "Offer the person one to four things they could say next, as buttons under the chat. Write each as they would say it to you, in at most ten words; longer only when a shorter one would be unclear. Call it at most once, and not at all when nothing is worth offering.",
    inputSchema: z.object({ suggestions: z.array(z.string()) }),
    execute: async ({ suggestions }) => {
      offered.splice(0, offered.length, ...cleanSuggestions(suggestions));
      return "Offered. Now give your answer, without listing them.";
    },
  });
}
