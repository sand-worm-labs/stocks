import type { AgentMessage } from "@/types/agent";

const RULE_TOOLS = new Set([
  "add_rule",
  "edit_rules",
  "remove_rule",
  "set_focus",
  "answer_questions",
]);

/// How many steps of a conversation have put something in each of the Studio's panels
export function countStepsByPanel(messages: AgentMessage[]) {
  const count = { research: 0, rules: 0 };
  for (const block of messages.flatMap(({ blocks }) => blocks)) {
    if (block.type !== "tool-run") continue;
    for (const { tool, isError } of block.steps) {
      if (isError) continue;
      if (RULE_TOOLS.has(tool)) count.rules += 1;
      // A step that names a notebook worked in it
      else if (tool === "add_to_research" || block.notebookUrl)
        count.research += 1;
    }
  }
  return count;
}
