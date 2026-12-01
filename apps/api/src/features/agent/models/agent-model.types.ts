// One model the chat can be run on, with what it costs for a million tokens (null when OpenRouter doesn't say)
export type AgentModel = {
  id: string;
  name: string;
  provider: string;
  contextLength: number | null;
  promptPricePerM: number | null;
  outputPricePerM: number | null;
  isFree: boolean;
};
