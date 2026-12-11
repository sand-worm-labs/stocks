import type { AgentMessage, ProposalStatus } from "@/types/agent";

// The conversation as the screen holds it. These are the changes to it, each returning a new list and nothing else, so they can be tested.

/// The message with this id replaced, or added at the end when it is new
export function withMessage(messages: AgentMessage[], message: AgentMessage) {
  const isThere = messages.some(({ id }) => id === message.id);
  return isThere
    ? messages.map(each => (each.id === message.id ? message : each))
    : [...messages, message];
}

/// What was said before the message with this id, which is what an edit of it keeps
export function listBefore(messages: AgentMessage[], messageId: string) {
  const index = messages.findIndex(({ id }) => id === messageId);
  return index === -1 ? messages : messages.slice(0, index);
}

/// The proposal in the message with this id, set to a new status
export function withProposalStatus(
  messages: AgentMessage[],
  messageId: string,
  status: ProposalStatus
) {
  return messages.map(message =>
    message.id === messageId
      ? {
          ...message,
          blocks: message.blocks.map(block =>
            block.type === "proposal" ? { ...block, status } : block
          ),
        }
      : message
  );
}

/// What the API has, put over what the screen has, so a message the person sent that is still on its way is not lost when the page looks
/// again. A message of the screen's own (not yet kept) stays at the end.
export function mergeThread(shown: AgentMessage[], kept: AgentMessage[]) {
  const keptIds = new Set(kept.map(({ id }) => id));
  const notYetKept = shown.filter(
    ({ id }) => !keptIds.has(id) && id.startsWith(LOCAL_PREFIX)
  );
  return [...kept, ...notYetKept];
}

export const LOCAL_PREFIX = "local-";

// Whether Sandworm's agent is at work, which is when the conversation is looked at again every few seconds to follow it
export const hasRunningWork = (messages: AgentMessage[]) =>
  messages.some(({ blocks }) =>
    blocks.some(
      block => block.type === "sandworm-run" && block.status === "running"
    )
  );

export const hasWaitingStep = (messages: AgentMessage[]) =>
  messages.some(({ blocks }) =>
    blocks.some(
      block => block.type === "proposal" && block.status === "pending"
    )
  );

// The steps of a message that did nothing but keep something in the research, or none
function keepSteps({ from, blocks }: AgentMessage) {
  const [block, ...others] = blocks;
  if (from !== "agent" || others.length || block?.type !== "tool-run") return;
  const isOnlyKeeping = block.steps.every(
    step => step.tool === "add_to_research" && !step.isError
  );
  return isOnlyKeeping ? { block, steps: block.steps } : undefined;
}

/// Each thing kept in the research is a message of its own, so a run of them is drawn as one, under the first one's id
export function withKeptTogether(messages: AgentMessage[]) {
  return messages.reduce<AgentMessage[]>((shown, message) => {
    const last = shown.at(-1);
    const before = last && keepSteps(last);
    const next = keepSteps(message);
    if (!last || !before || !next) return [...shown, message];

    const steps = [...before.steps, ...next.steps];
    const together = { ...last, blocks: [{ ...next.block, steps }] };
    return [...shown.slice(0, -1), together];
  }, []);
}

// The steps that put something in the research: an answer or finding kept there, or a cell written in its notebook
const KEEPING_TOOLS = ["add_to_research", "add_cell"];

const hasKept = ({ blocks }: AgentMessage) =>
  blocks.some(
    block =>
      block.type === "tool-run" &&
      block.steps.some(
        step => KEEPING_TOOLS.includes(step.tool) && !step.isError
      )
  );

/// The agent's answers that are in the research already: those it put something there for, since the person last spoke
export function findKeptAnswers(messages: AgentMessage[]) {
  const kept = new Set<string>();
  let isKeptThisTurn = false;
  for (const message of messages) {
    if (message.from === "user") {
      isKeptThisTurn = false;
      continue;
    }
    isKeptThisTurn ||= hasKept(message);
    const isAnswer = message.blocks.some(block => block.type === "text");
    if (isAnswer && isKeptThisTurn) kept.add(message.id);
  }
  return kept;
}
