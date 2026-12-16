import { agentMockData } from "@/_mockdata/agent";
import { routeHref } from "@/config/routes";
import {
  describePeriod,
  STANDARD_PERIOD_DAYS,
  testingOn,
} from "@/constants/research";
import type { ResearchResult } from "@/lib/research/result";
import type { AgentMessage, AgentScript } from "@/types/agent";
import type { Portfolio } from "@/types/portfolios";
import type { ResearchRun } from "@/types/store";

const toBriefMessage = ({ brief, id }: Portfolio): AgentMessage => ({
  id: `${id}-brief`,
  from: "user",
  blocks: [{ type: "text", text: brief }],
});

// Only the idea: what to do next is said by the AI's reply and its questions, and a second voice saying it is noise
export async function getRulesScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  const { status } = agentMockData.rules;
  return {
    status: { label: status, tone: "warning" },
    messages: [toBriefMessage(portfolio)],
  };
}

export async function getResearchScript(
  portfolio: Portfolio
): Promise<AgentScript> {
  const { status, intro } = agentMockData.research;

  return {
    status: { label: status, tone: "info" },
    messages: [
      toBriefMessage(portfolio),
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
      toBriefMessage(portfolio),
      {
        id: `${portfolio.id}-report`,
        from: "agent",
        blocks: [{ type: "text", text: intro }],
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
      toBriefMessage(portfolio),
      {
        id: `${portfolio.id}-research`,
        from: "agent",
        blocks: [
          {
            type: "text",
            text: testingOn(
              describePeriod(run.settings?.periodDays ?? STANDARD_PERIOD_DAYS)
            ),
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
      toBriefMessage(portfolio),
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
      toBriefMessage(portfolio),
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
