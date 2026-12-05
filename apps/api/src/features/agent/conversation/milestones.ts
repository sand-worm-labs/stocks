import { formatAmount } from "@/common/utils/format";
import type { AgentBlock } from "@/features/agent/types/agent-message.types";
import { getLedger } from "@/features/money/ledger";
import { LEDGER_KIND } from "@/features/money/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { LINK, NOTE, TEXT } from "./conversation.constants";
import { link, toLinks, note, say } from "./replies";

// What happened to a strategy that the conversation should say, in the words the agent would have used when it happened. Each is kept once,
// under its name, with the time it happened at, so the conversation reads in order from the idea on, wherever it was first opened.
export type Milestone = {
  key: "idea" | "research" | "live" | "closed";
  from: "user" | "agent";
  blocks: AgentBlock[];
  at: Date;
};

const findEventTime = (
  record: StrategyRecord,
  kind: StrategyRecord["events"][number]["kind"]
) => {
  const found = record.events.find(event => event.kind === kind);
  return found ? new Date(found.at) : undefined;
};

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function listMilestones(record: StrategyRecord): Milestone[] {
  const created = new Date(record.createdAt);
  const started = new Date(record.startedAt ?? record.updatedAt);
  const milestones: Milestone[] = [
    { key: "idea", from: "user", blocks: [say(record.brief)], at: created },
  ];

  const result = record.research?.result;
  if (result) {
    const worry = result.checks.find(({ tone }) => tone !== "good");
    const blocks: AgentBlock[] = [say(result.headline)];
    if (worry)
      blocks.push(
        note(
          NOTE.worthKnowing,
          worry.text,
          worry.tone === "bad" ? "negative" : "warning"
        )
      );
    blocks.push(toLinks(link(LINK.openTheResults, "report", record.id)));
    // Never before the idea, and never after it went live, however the times were kept
    const at = new Date(
      Math.min(
        Math.max(
          (findEventTime(record, "ready") ?? created).getTime(),
          created.getTime() + 1
        ),
        started.getTime() - 1
      )
    );
    milestones.push({ key: "research", from: "agent", blocks, at });
  }

  const hasTraded = record.status === "live" || record.status === "closed";
  if (hasTraded)
    milestones.push({
      key: "live",
      from: "agent",
      blocks: [say(describeStart(record))],
      at: started,
    });
  if (record.status === "closed" && record.closedAt) {
    milestones.push({
      key: "closed",
      from: "agent",
      blocks: [
        say(TEXT.milestones.closedOn(day.format(new Date(record.closedAt)))),
      ],
      at: new Date(record.closedAt),
    });
  }
  return milestones;
}

function describeStart(record: StrategyRecord) {
  const opening = getLedger(record).filter(
    ({ kind, at }) =>
      kind === LEDGER_KIND.buy &&
      Date.parse(at) <= Date.parse(record.startedAt ?? record.updatedAt) + 1000
  );
  const spent = opening.reduce((sum, { usdc }) => sum - usdc, 0);
  const when = day.format(new Date(record.startedAt ?? record.updatedAt));
  const how =
    record.funding?.mode === "testnet" ? TEXT.milestones.onTestnet : "";
  return TEXT.milestones.started(
    how,
    TEXT.done.stocks(opening.length),
    formatAmount(spent),
    when
  );
}
