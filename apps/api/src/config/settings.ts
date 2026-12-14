import { z } from "zod";

// Everything the API is set up with, from the environment, read here and nowhere else (a test fails on `process.env` anywhere else).
// A value that is set but wrong stops the API with its name, instead of it quietly doing something else.

const RESEARCH_PRODUCERS = ["template", "agent", "standin"] as const;
export type ResearchProducer = (typeof RESEARCH_PRODUCERS)[number];

const url = z
  .string()
  .url()
  .transform(value => value.replace(/\/$/, ""));
const flag = z.enum(["true", "false"]).transform(value => value === "true");

// https://app.example/api is edited over wss://app.example/yjs
const socketBeside = (apiUrl?: string) =>
  apiUrl?.replace(/^http/, "ws").replace(/(\/api)?$/, "/yjs");

const schema = z.object({
  NODE_ENV: z.string().optional(),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .optional(),
  PORT: z.coerce.number().int().positive().default(4000),
  TRUST_PROXY: flag.default("false"),

  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: flag.default("false"),

  // Signs sessions, chat passes, share links and agents' tokens. The web app has the same one.
  AUTH_SECRET: z.string().min(32).optional(),
  // Switched off only to work on the app without a wallet
  AUTH_REQUIRED: flag.default("true"),
  // The key the web app's server sends
  STOCKS_API_KEY: z.string().optional(),
  // The fixed agent token, for trying an agent on your own strategies
  STOCKS_AGENT_TOKEN: z.string().optional(),
  STOCKS_AGENT_OWNER_ID: z.string().uuid().optional(),
  NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID: z.string().optional(),

  // The main Sandworm app's API, with its /api prefix, and where its notebooks are opened
  SANDWORM_API_URL: url.optional(),
  SANDWORM_WEB_URL: url.default("https://app.sandwormlab.xyz"),
  // Sandworm's own MCP server (its /mcp address). With it, an agent connected to the Stocks MCP has every Sandworm tool too, as the person.
  SANDWORM_MCP_URL: url.optional(),
  // Sandworm's editing socket, which a notebook's dashboard is read from. Left unset it is /yjs beside SANDWORM_API_URL.
  SANDWORM_WS_URL: url.optional(),
  // How Stocks is one of Sandworm's apps ("Sign in with Sandworm"): the id and secret Sandworm has for it (its OAUTH_APPS), and where people
  // reach the web app, which is where Sandworm sends them back to (APP_URL/api/auth/sandworm/callback must be one of its redirect URLs)
  SANDWORM_OAUTH_CLIENT_ID: z.string().optional(),
  SANDWORM_OAUTH_CLIENT_SECRET: z.string().optional(),
  APP_URL: url.optional(),
  RESEARCH_PRODUCER: z.enum(RESEARCH_PRODUCERS).optional(),

  // The agent in the app's chat (apps/agent). Without it the chat answers from its rules alone.
  AGENT_APP_URL: url.optional(),

  // Where the browser connects for chat
  REALTIME_WS_URL: z.string().url().optional(),

  // OpenRouter's management key. With it each person gets their own key for their AI, with their credit as its limit. Without it the
  // agent app runs the model on what it has of its own.
  OPENROUTER_MANAGEMENT_KEY: z.string().optional(),

  // The private key of the app's own Base Sepolia wallet, which sends a test wallet a little ETH when its person presses Get gas, so people need
  // none of their own to claim the test USDC or trade. Without it nothing is given. A wallet is sent twice GAS_MIN_ETH when it holds less than GAS_MIN_ETH.
  GAS_WALLET_PRIVATE_KEY: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/)
    .transform(key => key as `0x${string}`)
    .optional(),
  GAS_MIN_ETH: z.string().default("0.001"),
  // A Coinbase Developer Platform key, the same as apps/gas-keeper's. With it a wallet the app wallet can't give to is given ETH from
  // Coinbase's faucet instead, so a test still works when the app wallet is dry or isn't set.
  CDP_API_KEY_ID: z.string().min(1).optional(),
  CDP_API_KEY_SECRET: z.string().min(1).optional(),

  COINGECKO_API_KEY: z.string().optional(),
  // The SEC asks whoever reads its filings to give an address to reach them at. Without it, company accounts and filings aren't read.
  SEC_CONTACT_EMAIL: z.string().email().optional(),
  // A free key from currentsapi.services, for headlines about a company. Without it, the news isn't read.
  CURRENTS_API_KEY: z.string().min(1).optional(),
  // A key from newsdata.io, searched when the news above has no requests left for the day
  NEWSDATA_API_KEY: z.string().min(1).optional(),
  // A key from openrouter.ai of the app's own, for a small model to say what each headline is about. Without it fixed word lists decide.
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  HEADLINE_MODEL: z.string().default("anthropic/claude-haiku-5.5"),
  // The subgraph that lists what is deployed (apps/contracts/subgraph). Without it nothing deployed is listed.
  SUBGRAPH_URL: z.string().url().optional(),
  MARKET_CACHE_DIR: z.string().optional(),
});

// A setting left empty in a file ("RESEARCH_PRODUCER=") is one that isn't set
const filled = (environment: NodeJS.ProcessEnv) =>
  Object.fromEntries(
    Object.entries(environment).filter(([, value]) => value !== "")
  );

function read(environment: NodeJS.ProcessEnv) {
  const parsed = schema.safeParse(filled(environment));
  if (parsed.success) return parsed.data;

  const wrong = parsed.error.issues.map(
    ({ path, message }) => `${path.join(".")}: ${message}`
  );
  throw new Error(`The API is set up wrong. ${wrong.join("; ")}`);
}

// A Coinbase key is both halves or none
const readCoinbaseKeys = (keyId?: string, keySecret?: string) =>
  keyId && keySecret ? { keyId, keySecret } : undefined;

// Read each time it is asked for, so a test can change a setting
export function settings() {
  const env = read(process.env);
  const isProduction = env.NODE_ENV === "production";
  // With Sandworm to run on, an asked-for backtest runs there unless something else is chosen; without it, the stand-in does
  const defaultProducer: ResearchProducer = env.SANDWORM_API_URL
    ? "template"
    : "standin";

  return {
    isProduction,
    logLevel: env.LOG_LEVEL ?? (isProduction ? "info" : "debug"),
    port: env.PORT,
    trustProxy: env.TRUST_PROXY,
    database: { url: env.DATABASE_URL, ssl: env.DATABASE_SSL },
    auth: {
      secret: env.AUTH_SECRET,
      isRequired: env.AUTH_REQUIRED,
      dynamicEnvironmentId: env.NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID,
    },
    serviceKey: env.STOCKS_API_KEY,
    indexer: { url: env.SUBGRAPH_URL },
    agent: {
      token: env.STOCKS_AGENT_TOKEN,
      ownerId: env.STOCKS_AGENT_OWNER_ID,
    },
    agentApp: { url: env.AGENT_APP_URL },
    openrouter: { managementKey: env.OPENROUTER_MANAGEMENT_KEY },
    sandworm: {
      apiUrl: env.SANDWORM_API_URL,
      webUrl: env.SANDWORM_WEB_URL,
      mcpUrl: env.SANDWORM_MCP_URL,
      wsUrl: env.SANDWORM_WS_URL ?? socketBeside(env.SANDWORM_API_URL),
      oauth: {
        clientId: env.SANDWORM_OAUTH_CLIENT_ID,
        clientSecret: env.SANDWORM_OAUTH_CLIENT_SECRET,
      },
    },
    appUrl: env.APP_URL,
    researchProducer: env.RESEARCH_PRODUCER ?? defaultProducer,
    // Locally the realtime server runs on its own port; anywhere else it has to be said
    realtimeUrl:
      env.REALTIME_WS_URL ?? (isProduction ? undefined : "ws://localhost:3002"),
    gas: {
      walletKey: env.GAS_WALLET_PRIVATE_KEY,
      minEth: env.GAS_MIN_ETH,
      coinbase: readCoinbaseKeys(env.CDP_API_KEY_ID, env.CDP_API_KEY_SECRET),
    },
    coingeckoKey: env.COINGECKO_API_KEY,
    secContactEmail: env.SEC_CONTACT_EMAIL,
    currentsKey: env.CURRENTS_API_KEY,
    newsDataKey: env.NEWSDATA_API_KEY,
    headlines: { key: env.OPENROUTER_API_KEY, model: env.HEADLINE_MODEL },
    marketCacheDir: env.MARKET_CACHE_DIR,
  };
}

// What the API can't start without
export function checkSettings() {
  const { database, serviceKey, auth, researchProducer, sandworm } = settings();
  if (!database.url) throw new Error("DATABASE_URL is not set");
  if (!serviceKey) throw new Error("STOCKS_API_KEY is not set");
  if (!auth.secret)
    throw new Error(
      "AUTH_SECRET is not set. It is the web app's, 32 characters or more"
    );

  const needsSandworm = researchProducer === "template";
  if (needsSandworm && !sandworm.apiUrl)
    throw new Error(
      `RESEARCH_PRODUCER=${researchProducer} needs SANDWORM_API_URL`
    );
}
