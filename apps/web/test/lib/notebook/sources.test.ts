import { describe, expect, it } from "vitest";

import {
  listAnswerPages,
  listSources,
  toSavedSources,
} from "@/lib/notebook/sources";
import type { NotebookView } from "@/lib/notebook/view";
import type { AgentBlock, AgentMessage } from "@/types/agent";

const said = (
  text: string,
  from: AgentMessage["from"] = "agent"
): AgentMessage => ({ id: text, from, blocks: [{ type: "text", text }] });

describe("the sources of a conversation", () => {
  it("takes every page an answer links, with what it was given for", () => {
    const answer = [
      "1. Valuations are high. (Finder) https://www.finder.com/robotics-stocks",
      "",
      "2. **Nvidia** is down ([source](https://www.reddit.com/r/stocks/comments/1/)).",
      "- Smaller names may do better:",
      "https://www.facebook.com/marketbeatcom/videos/robots/",
    ].join("\n");

    expect(listSources([said(answer)])).toEqual([
      {
        text: "Valuations are high. (Finder)",
        url: "https://www.finder.com/robotics-stocks",
      },
      {
        text: "Nvidia is down.",
        url: "https://www.reddit.com/r/stocks/comments/1/",
      },
      {
        text: "Smaller names may do better",
        url: "https://www.facebook.com/marketbeatcom/videos/robots/",
      },
    ]);
  });

  it("keeps a research finding's own words and lists its page once", () => {
    const url = "https://www.fool.com/robotics";
    const research: AgentBlock = {
      type: "tool-run",
      steps: [
        { tool: "finding", url, kind: "read", text: "Wide.", isError: false },
      ],
    };

    const sources = listSources([
      { id: "run", from: "agent", blocks: [research] },
      said(`See ${url}`),
      said(`Again ${url}`),
    ]);

    expect(sources).toEqual([{ text: "Wide.", url }]);
  });

  it("leaves out the notebook, the app, code and what the person typed", () => {
    const id = "0f8fad5b-d9cb-469f-a165-70867728950e";

    const sources = listSources([
      said(`Notebook: https://sandworm.dev/workspace/${id}/documents/${id}`),
      said("Open http://localhost:3001/strategies and `https://rpc.example`"),
      said("What about https://example.com/mine?", "user"),
    ]);

    expect(sources).toEqual([]);
  });

  it("takes the pages the notebook links, with the paragraph each is under", () => {
    const view: NotebookView = {
      title: "Research",
      dashboard: [],
      notebook: [
        {
          id: "words",
          kind: "cell",
          type: "markdown",
          title: "",
          outputs: [
            {
              type: "markdown",
              text: "Valuations are high.\n\n[Source](https://example.com/a)\n\n![chart](https://example.com/chart.png)",
            },
            {
              type: "html",
              html: '<script src="https://cdn.example/plot.js"></script><a href="https://example.com/b">Filing</a>',
            },
          ],
        },
      ],
    };

    expect(listSources([], view)).toEqual([
      { text: "Valuations are high.", url: "https://example.com/a" },
      { text: "Filing", url: "https://example.com/b" },
    ]);
  });

  it("adds the pages saved with the result, once each", () => {
    const saved = toSavedSources([
      { title: "Prices" },
      { title: "Filing", url: "https://example.com/a" },
      { title: "Report", url: "https://example.com/b" },
    ]);

    const sources = listSources(
      [said("Rates fell. https://example.com/a")],
      undefined,
      saved
    );

    expect(sources).toEqual([
      { text: "Rates fell.", url: "https://example.com/a" },
      { text: "Report", url: "https://example.com/b" },
    ]);
  });
});

describe("the pages one answer links to", () => {
  it("leaves out the notebook and the app, and is empty for an ordinary answer", () => {
    const answer = (text: string) =>
      listAnswerPages({
        id: "a",
        from: "agent",
        blocks: [{ type: "text", text }],
      });

    const linked = answer(
      "Orders rose ([a.com](https://a.com/x)), see [the app](http://localhost:3001)."
    );

    expect(linked.map(({ url }) => url)).toEqual(["https://a.com/x"]);
    expect(answer("Your budget is $500.")).toEqual([]);
  });
});
