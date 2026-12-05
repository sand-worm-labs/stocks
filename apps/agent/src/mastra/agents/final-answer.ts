import { CUT_SHORT } from "../../constants";
import { SUGGEST_TOOL } from "../tools/suggest-replies-tool";

type Step = {
  text: string;
  toolCalls: { payload: { toolName: string } }[];
};

// Offering replies is how a turn is closed, so words written beside it are the answer and not a note before a step
const isWorking = ({ toolCalls }: Step) =>
  toolCalls.some(({ payload }) => payload.toolName !== SUGGEST_TOOL);

const findLongest = (texts: string[]) =>
  texts.reduce((kept, text) => (text.length > kept.length ? text : kept), "");

/// What the person reads: what was said once the work was done. A model writes a line before each step and often says its answer twice, and
/// all of that run together is not an answer.
export function getFinalAnswer(steps: Step[]) {
  const lastWork = steps.findLastIndex(isWorking);
  const closing = steps.slice(lastWork + 1);
  const closingTexts = closing.map(({ text }) => text.trim());
  const answer = findLongest(closingTexts);
  if (answer) return answer;

  // Nothing was said after the last step. A line from before it ("I'll change the budget") would read as done when it may not be.
  const hasWorked = lastWork >= 0;
  return hasWorked ? CUT_SHORT : "";
}
