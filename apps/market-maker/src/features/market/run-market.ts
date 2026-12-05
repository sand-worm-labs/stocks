import { writeFile } from "node:fs/promises";
import { privateKeyToAccount } from "viem/accounts";
import { errorMessage, log } from "../../common/log.js";
import { sleep } from "../../common/sleep.js";
import type { MarketConfig } from "../../core/config/market.config.js";
import { connectTestnetReader } from "../../infrastructure/base-sepolia/testnet-clients.js";
import { checkPrices } from "./check-prices.js";
import { createMarket } from "./create-market.js";
import { createKeeperState, keepOnce, stirOnce } from "./keep-prices.js";
import { readMarkets } from "./market-files.js";
import type { PriceFeed } from "./prices.js";
import { formatReport, reportAsJson, type Snapshot } from "./report.js";

type Counts = {
  startedAt: number;
  balanceAtStart: bigint;
  balance: bigint;
  rounds: number;
  drifted: number;
  trades: number;
};

type Run = {
  config: MarketConfig;
  readPrices: PriceFeed;
  keeper: ReturnType<typeof createKeeperState>;
  totals: { rounds: number; drifted: number; trades: number };
  // When each of the occasional jobs was last done
  last: { create: number; report: number; activity: number };
  startedAt: number;
  balanceAtStart: bigint;
  readBalance: () => Promise<bigint>;
};

const isDue = (lastAt: number, everySeconds: number) =>
  Date.now() - lastAt >= everySeconds * 1000;

function createBalanceReader({ testnetRpcUrl, privateKey }: MarketConfig) {
  const reader = connectTestnetReader(testnetRpcUrl);
  const account = privateKey
    ? privateKeyToAccount(privateKey).address
    : undefined;
  return async () => (account ? reader.getBalance({ address: account }) : 0n);
}

async function startRun(
  config: MarketConfig,
  readPrices: PriceFeed
): Promise<Run> {
  const readBalance = createBalanceReader(config);
  const startedAt = Date.now();
  return {
    config,
    readPrices,
    keeper: createKeeperState(),
    totals: { rounds: 0, drifted: 0, trades: 0 },
    last: { create: 0, report: 0, activity: Date.now() },
    startedAt,
    balanceAtStart: await readBalance(),
    readBalance,
  };
}

async function reportIfDue(run: Run) {
  const { config, readPrices, last } = run;
  if (!isDue(last.report, config.reportSeconds)) return;
  await report(config, readPrices, {
    startedAt: run.startedAt,
    balanceAtStart: run.balanceAtStart,
    balance: await run.readBalance(),
    ...run.totals,
  });
  last.report = Date.now();
}

// One pass: make what is missing, trade the pools back, move a few so the market looks alive, and report
async function runRound(run: Run) {
  const { config, readPrices, keeper, totals, last } = run;
  if (isDue(last.create, config.createAgainSeconds)) {
    await createMarket(config, readPrices);
    last.create = Date.now();
  }
  const markets = await readMarkets(config.marketFile);
  const { drifted, trades } = await keepOnce(
    config,
    markets,
    keeper,
    readPrices
  );
  totals.rounds++;
  totals.drifted += drifted;
  totals.trades += trades;

  if (isDue(last.activity, config.activitySeconds)) {
    totals.trades += await stirOnce(config, markets, keeper, readPrices);
    last.activity = Date.now();
  }
  await reportIfDue(run);
}

export async function runMarket(
  config: MarketConfig,
  readPrices: PriceFeed
): Promise<void> {
  const run = await startRun(config, readPrices);
  let isStopping = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => (isStopping = true));

  const mode = config.isDryRun ? "dry run, nothing is sent" : "live";
  log(`running (${mode}); a report every ${config.reportSeconds} seconds`);
  while (!isStopping) {
    try {
      await runRound(run);
    } catch (error) {
      log(`round failed: ${errorMessage(error)}`);
    }
    await sleep(config.pollSeconds * 1000);
  }
  log("stopped");
}

async function report(
  config: MarketConfig,
  readPrices: PriceFeed,
  counts: Counts
): Promise<void> {
  const markets = await readMarkets(config.marketFile);
  const snapshot: Snapshot = {
    at: new Date(),
    uptimeSeconds: Math.floor((Date.now() - counts.startedAt) / 1000),
    pools: markets.length,
    apart: await checkPrices(config, markets, readPrices, () => undefined),
    rounds: counts.rounds,
    drifted: counts.drifted,
    trades: counts.trades,
    balanceAtStart: counts.balanceAtStart,
    balanceNow: counts.balance,
  };
  log(formatReport(snapshot));
  await writeFile(config.reportFile, reportAsJson(snapshot) + "\n");
}
