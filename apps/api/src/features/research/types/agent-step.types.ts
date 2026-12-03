export type AgentStep = {
  label: string;
  state: "done" | "running" | "waiting";
  note?: string;
  url?: string;
};
