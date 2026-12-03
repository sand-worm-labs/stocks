import { agentMockData } from "@/_mockdata/agent";
import { routeHref } from "@/config/routes";
import type { ResearchResult } from "@/lib/research/result";
import type { AgentMessage, AgentScript } from "@/types/agent";
import type { Portfolio } from "@/types/portfolios";
import type { Rule } from "@/types/rules";
import type { ResearchRun } from "@/types/store";

const brief = ({ brief, id }: Portfolio): AgentMessage => ({
  id: `${id}-brief`,
  from: "user",
  blocks: [{ type: "text", text: brief }],
});

type RulesInput = { rules: Rule[] };

export async function getRulesScript(
  portfolio: Portfolio,
  { rules }: RulesInput
): Promise<AgentScript> {
  const { status } = agentMockData.rules;
  // The rules are in the diagram and Confirm is in the page's header, so the chat speaks only when there are no rules yet
  const noRulesYet: AgentMessage = {
    id: `${portfolio.id}-rules`,
    from: "agent",
    blocks: [
      {
        type: "text",
        text: "You haven't set any rules yet, and I won't assume any. Tell me them here, or use Add a rule in the diagram.",
      },
    ],
  };

  return {
    status: { label: status, tone: "warning" },
    messages: rules.length
      ? [brief(portfolio)]
      : [brief(portfolio), noRulesYet],
  };
}

export async function getResearchScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  const { status, intro } = agentMockData.research;

  return {
    status: { label: status, tone: "info" },
    messages: [
      brief(portfolio),
      {
        id: `${portfolio.id}-research`,
        from: "agent",
        blocks: [
          { type: "text", text: intro },
          {
            type: "actions",
            actions: [
              {
                label: "Skip to the results",
                route: "report",
                slug: portfolio.id,
                intent: "outline",
                flow: "skip",
              },
            ],
          },
        ],
      },
    ],
  };
}

export async function getReportScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  const { status, intro } = agentMockData.report;

  return {
    status: { label: status, tone: "positive" },
    messages: [
      brief(portfolio),
      {
        id: `${portfolio.id}-report`,
        from: "agent",
        blocks: [
          { type: "text", text: intro },
          {
            type: "actions",
            actions: [
              {
                label: "Review and trade",
                route: "buy",
                slug: portfolio.id,
                intent: "dark",
              },
              {
                label: "Refine",
                route: "adapt",
                slug: portfolio.id,
                intent: "outline",
              },
            ],
          },
        ],
      },
    ],
  };
}

// The sidebar while Sandworm does the research: what is being done, and what went wrong if it did.
export async function getLiveResearchScript(
  portfolio: Portfolio,
  run: ResearchRun
): Promise<AgentScript> {
  const failed = Boolean(run.error);

  return {
    status: failed
      ? { label: "Research stopped", tone: "negative" }
      : { label: "Researching on Sandworm", tone: "info" },
    messages: [
      brief(portfolio),
      {
        id: `${portfolio.id}-research`,
        from: "agent",
        blocks: [
          {
            type: "text",
            text: "I'm testing this on three years of real prices. The work is done in one notebook in your Sandworm account, linked here when it is made, so you can open it and read every number.",
          },
          ...(run.error
            ? [
                {
                  type: "note" as const,
                  label: "What went wrong",
                  text: run.error,
                  tone: "negative" as const,
                },
              ]
            : []),
        ],
      },
    ],
  };
}

const TONE_OF_VERDICT = {
  good: "positive",
  warn: "warning",
  bad: "negative",
} as const;

// The sidebar once the research is done: what it found, in its own words, with the notebook it was found in. The cautions come first.
export async function getResultScript(
  portfolio: Portfolio,
  result: ResearchResult
): Promise<AgentScript> {
  const worries = result.checks
    .filter(({ tone }) => tone !== "good")
    .slice(0, 2);

  return {
    status: {
      label: result.verdict?.label ?? "Research done",
      tone: TONE_OF_VERDICT[result.verdict?.tone ?? "good"],
    },
    messages: [
      brief(portfolio),
      {
        id: `${portfolio.id}-report`,
        from: "agent",
        blocks: [
          { type: "text", text: result.headline },
          ...worries.map(({ tone, text }) => ({
            type: "note" as const,
            label: "Worth knowing",
            text,
            tone: tone === "bad" ? ("negative" as const) : ("warning" as const),
          })),
          {
            type: "actions",
            actions: [
              {
                label: "Review and trade",
                route: "buy",
                slug: portfolio.id,
                intent: "dark",
              },
              {
                label: "Refine",
                route: "adapt",
                slug: portfolio.id,
                intent: "outline",
              },
            ],
          },
        ],
      },
    ],
  };
}

export async function getAdaptScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  const { status, intro, changes } = agentMockData.adapt;

  return {
    status: { label: status, tone: "info" },
    messages: [
      brief(portfolio),
      {
        id: `${portfolio.id}-adapt`,
        from: "agent",
        blocks: [
          { type: "text", text: intro },
          { type: "chips", label: "Try a change", chips: [...changes] },
        ],
      },
    ],
  };
}

export async function getCantMeetScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  const { status, intro, waysOut } = agentMockData.cantMeet;

  return {
    status: { label: status, tone: "negative" },
    messages: [
      brief(portfolio),
      {
        id: `${portfolio.id}-cant-meet`,
        from: "agent",
        blocks: [
          { type: "text", text: intro },
          {
            type: "chips",
            label: "Pick one and I'll redo the rules",
            chips: [...waysOut],
          },
        ],
      },
    ],
  };
}

// The sidebar of a strategy that is trading. What is said in it is the conversation the API keeps for the strategy, not a script.
export async function getLiveScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  return {
    status: { label: "Watching", tone: "positive" },
    activityHref:
      routeHref("portfolioActivity", undefined, portfolio.id) ?? undefined,
    messages: [],
  };
}
