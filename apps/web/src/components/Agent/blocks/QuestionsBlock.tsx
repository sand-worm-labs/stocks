import { formatCount } from "@/lib/format";
import type { AgentBlock, QuestionsStatus } from "@/types/agent";

type QuestionsBlockProps = {
  block: Extract<AgentBlock, { type: "questions" }>;
};

const CLOSED: Record<Exclude<QuestionsStatus, "open">, string> = {
  answered: "Questions answered.",
  skipped: "Questions skipped.",
  superseded: "Replaced by newer questions.",
  locked: "Questions closed: the rules are confirmed.",
};

// Where in the conversation the questions were asked. They are answered on the card below it.
export function QuestionsBlock({
  block: { items, status },
}: QuestionsBlockProps) {
  return (
    <p data-block className="text-ink-400 text-[13px]">
      {status === "open"
        ? `${formatCount(items.length, "question")} to finish your strategy.`
        : CLOSED[status]}
    </p>
  );
}
