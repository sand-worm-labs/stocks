import type { BrowserKeys } from "./lib/browserbase";
import type { Level } from "./lib/log";

// What this app is told by its environment. Read once, so a missing setting is found when it starts, not on someone's first message.
export type Config = {
  port: number;
  // The API, asked who a token belongs to and, as the person, for the stocks on Base
  apiUrl: string;
  // The Stocks MCP server: every action a person can take in the app, as the chat's tools
  mcpUrl: string;
  // Sandworm's API, which the model is run through: it holds the person's key, their spending limit and the model their workspace
  // uses. The model itself is not here: the person sends it with every message. A test points `modelUrl` at a stand-in instead.
  sandwormApiUrl: string;
  modelUrl?: string;
  // This app's own OpenRouter key. With it the model is called on OpenRouter directly, as this app; without it, through Sandworm's proxy.
  openrouterApiKey?: string;
  // Exa's API key, for searching and reading the web. Used before Decodo when both are there.
  exaApiKey?: string;
  // Decodo's API key, for searching the web. Without it the agent has no web search, and says so.
  decodoApiKey?: string;
  // Browserbase's key and project, for reading a page in a real browser. Without both there is no browser.
  browser?: BrowserKeys;
  // Hard limits on one run, so a model that loops can't run up a bill or hold a connection
  maxSteps: number;
  maxSeconds: number;
  // How much is written to the log: debug, info, warn or error
  logLevel: Level;
};

const parsePositiveNumber = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return value && Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const LEVELS: Level[] = ["debug", "info", "warn", "error"];
const parseLogLevel = (value: string | undefined): Level =>
  LEVELS.find(level => level === value) ?? "info";

function readBrowserKeys(env: NodeJS.ProcessEnv): BrowserKeys | undefined {
  const apiKey = env.BROWSERBASE_API_KEY?.trim();
  const projectId = env.BROWSERBASE_PROJECT_ID?.trim();
  if (!apiKey || !projectId) return undefined;

  return { apiKey, projectId };
}

const trimSlash = (url: string) => url.replace(/\/$/, "");

// Where everything this app calls is
const readAddresses = (env: NodeJS.ProcessEnv) => ({
  apiUrl: trimSlash(env.STOCKS_API_URL ?? "http://localhost:4000"),
  mcpUrl: env.STOCKS_MCP_URL ?? "http://localhost:4100/mcp",
  sandwormApiUrl: trimSlash(env.SANDWORM_API_URL ?? ""),
  modelUrl: env.MODEL_URL || undefined,
});

// Who pays for the model, the search and the browser
const readKeys = (env: NodeJS.ProcessEnv) => ({
  openrouterApiKey: env.OPENROUTER_API_KEY || undefined,
  exaApiKey: env.EXA_API_KEY?.trim() || undefined,
  decodoApiKey: env.DECODO_API_KEY?.trim() || undefined,
  browser: readBrowserKeys(env),
});

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (!env.OPENROUTER_API_KEY && !env.SANDWORM_API_URL && !env.MODEL_URL) {
    throw new Error(
      "Set OPENROUTER_API_KEY, or SANDWORM_API_URL to run the model through Sandworm"
    );
  }

  return {
    port: parsePositiveNumber(env.PORT, 4200),
    ...readAddresses(env),
    ...readKeys(env),
    maxSteps: parsePositiveNumber(env.AGENT_MAX_STEPS, 40),
    maxSeconds: parsePositiveNumber(env.AGENT_MAX_SECONDS, 270),
    logLevel: parseLogLevel(env.LOG_LEVEL),
  };
}
