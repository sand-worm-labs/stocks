import { type Address, parseEther } from "viem";
import { z } from "zod";

import { CLAIM_WEI, type Share } from "../features/gas/daily-claims.js";

// The market maker's wallet and the API's gas wallet, which split the faucet's 0.1 ETH a day
const DEFAULT_SHARES =
  "0xA26976aC01cE61041c784a61d20423eF01f0d9B2:0.07,0x12B26F9dbfB7D7Ce393FF89b933B158345183b21:0.03";

const SHARE = /^(0x[0-9a-fA-F]{40}):(\d+(?:\.\d+)?)$/;

const shareSchema = z
  .string()
  .regex(SHARE, "each share is <0x address>:<ETH a day>")
  .transform((item): Share => {
    const [wallet = "", eth = ""] = item.split(":");
    // The pattern above has checked that it is an address
    return { wallet: wallet as Address, perDay: parseEther(eth) };
  })
  .refine(
    ({ perDay }) => perDay >= CLAIM_WEI,
    "a share is at least one claim, 0.0001 ETH"
  );

const configSchema = z.object({
  CDP_API_KEY_ID: z.string().min(1),
  CDP_API_KEY_SECRET: z.string().min(1),
  DAILY_SHARES: z
    .string()
    .default(DEFAULT_SHARES)
    .transform(list => list.split(",").map(item => item.trim()))
    .pipe(z.array(shareSchema)),
});

export type GasKeeperConfig = {
  cdpKeyId: string;
  cdpKeySecret: string;
  shares: Share[];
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
    shares: values.DAILY_SHARES,
  };
}
