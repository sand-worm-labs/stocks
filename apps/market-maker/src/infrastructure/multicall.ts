import type { Abi, Address, PublicClient } from "viem";
import { splitIntoBatches, mapInBatches } from "../common/batches.js";

export const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

export type Read = {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
};

const READS_PER_REQUEST = 500;
const REQUESTS_AT_ONCE = 3;

export const asBigint = (answer: unknown): bigint =>
  typeof answer === "bigint" ? answer : 0n;

export async function readEach(
  client: PublicClient,
  reads: Read[],
  blockNumber?: bigint
): Promise<unknown[]> {
  const answers = await mapInBatches(
    splitIntoBatches(reads, READS_PER_REQUEST),
    REQUESTS_AT_ONCE,
    async batch => {
      const results = await client.multicall({
        multicallAddress: MULTICALL3,
        allowFailure: true,
        batchSize: 0,
        blockNumber,
        contracts: batch,
      });
      return results.map(result =>
        result.status === "success" ? result.result : undefined
      );
    }
  );
  return answers.flat();
}
