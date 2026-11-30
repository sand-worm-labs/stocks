import type { Intent } from './understand';

// The tools an agent from outside calls (through the Stocks MCP), and what the app's own agent would say to the same thing. The chat shows that
// answer, so the rules, how a strategy is doing and what the research found read the same whoever asked: the person, in the chat, or an agent.
export const INTENT_OF_TOOL: Record<string, Intent> = {
  get_rules: { kind: 'rules' },
  edit_rules: { kind: 'rules' },
  confirm_rules: { kind: 'rules' },
  get_status: { kind: 'standing' },
  get_report: { kind: 'research' },
};
