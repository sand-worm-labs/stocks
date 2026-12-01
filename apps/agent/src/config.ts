import type { Level } from "./log";

// What this app is told by its environment. Read once, so a missing setting is found when it starts, not on someone's first message.
export type Config = {
  port: number;
  // The Stocks MCP server's address: the one place this agent reaches the app through, as any outside agent does
  mcpUrl: string;
  // The API, asked only who a token belongs to
  apiUrl: string;
  // Sandworm's API, which the model is run through: it holds the person's key, their spending limit and the model their workspace
  // uses. The model itself is not here: the person sends it with every message. A test points `modelUrl` at a stand-in instead.
  sandwormApiUrl: string;
  modelUrl?: string;
  // Hard limits on one message, so a model that loops can't run up a bill or hold a connection
  maxSteps: number;
  maxSeconds: number;
  // How much is written to the log: debug, info, warn or error
  logLevel: Level;
};

const number = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return value && Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const LEVELS: Level[] = ["debug", "info", "warn", "error"];
const levelOf = (value: string | undefined): Level =>
  LEVELS.find(level => level === value) ?? "info";

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (!env.SANDWORM_API_URL && !env.MODEL_URL) {
    throw new Error("Set SANDWORM_API_URL: the model is run through Sandworm");
  }

  return {
    port: number(env.PORT, 4200),
    mcpUrl: env.STOCKS_MCP_URL ?? "http://localhost:4100/mcp",
    apiUrl: (env.STOCKS_API_URL ?? "http://localhost:4000").replace(/\/$/, ""),
    sandwormApiUrl: (env.SANDWORM_API_URL ?? "").replace(/\/$/, ""),
    modelUrl: env.MODEL_URL || undefined,
    maxSteps: number(env.AGENT_MAX_STEPS, 12),
    maxSeconds: number(env.AGENT_MAX_SECONDS, 180),
    logLevel: levelOf(env.LOG_LEVEL),
  };
}
