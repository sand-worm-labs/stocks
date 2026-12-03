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

export async function runMarket(
  config: MarketConfig,
  readPrices: PriceFeed
): Promise<void> {
  const reader = connectTestnetReader(config.testnetRpcUrl);
  const account = config.privateKey
    ? privateKeyToAccount(config.privateKey).address
    : undefined;
  const balance = async () =>
    account ? reader.getBalance({ address: account }) : 0n;

  const startedAt = Date.now();
  const balanceAtStart = await balance();
  const keeper = createKeeperState();
  const totals = { rounds: 0, drifted: 0, trades: 0 };
  let isStopping = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => (isStopping = true));

  let lastCreate = 0;
  let lastReport = 0;
  let lastActivity = Date.now();
  log(
    `running (${config.isDryRun ? "dry run, nothing is sent" : "live"}); a report every ${config.reportSeconds} seconds`
  );
  while (!isStopping) {
    try {
      if (Date.now() - lastCreate >= config.createAgainSeconds * 1000) {
        await createMarket(config, readPrices);
        lastCreate = Date.now();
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

      if (Date.now() - lastActivity >= config.activitySeconds * 1000) {
        totals.trades += await stirOnce(config, markets, keeper, readPrices);
        lastActivity = Date.now();
      }

      if (Date.now() - lastReport >= config.reportSeconds * 1000) {
        await report(config, readPrices, {
          startedAt,
          balanceAtStart,
          balance: await balance(),
          ...totals,
        });
        lastReport = Date.now();
      }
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
