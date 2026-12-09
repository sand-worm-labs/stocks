import { type Address, parseEther } from "viem";
import { z } from "zod";

const addressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x address")
  .transform(value => value as Address);

const configSchema = z.object({
  CDP_API_KEY_ID: z.string().min(1),
  CDP_API_KEY_SECRET: z.string().min(1),
  WATCHED_ADDRESSES: z
    .string()
    .transform(list => list.split(",").map(item => item.trim()))
    .pipe(z.array(addressSchema).min(1, "name at least one wallet")),
  MIN_ETH: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .default("0.01"),
  CHECK_SECONDS: z.coerce.number().int().positive().default(60),
  TESTNET_RPC_URL: z.string().url().default("https://sepolia.base.org"),
});

export type GasKeeperConfig = {
  cdpKeyId: string;
  cdpKeySecret: string;
  wallets: Address[];
  minBalance: bigint;
  checkSeconds: number;
  rpcUrl: string;
};

export function readConfig(
  env: Record<string, string | undefined>
): GasKeeperConfig {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      issue => `${issue.path.join(".")}: ${issue.message}`
    );
    throw new Error(`The gas keeper is not set up: ${problems.join("; ")}`);
  }
  const values = parsed.data;
  return {
    cdpKeyId: values.CDP_API_KEY_ID,
    cdpKeySecret: values.CDP_API_KEY_SECRET,
    wallets: values.WATCHED_ADDRESSES,
    minBalance: parseEther(values.MIN_ETH),
    checkSeconds: values.CHECK_SECONDS,
    rpcUrl: values.TESTNET_RPC_URL,
  };
}
