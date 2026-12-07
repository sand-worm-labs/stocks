import type { Market } from "@/types/pipeline";

const createStock = (
  symbol: string,
  name: string,
  liquidity = 500_000,
  price = 100
) => ({ symbol, name, price, liquidity });
export const market: Market = {
  stocks: [
    createStock("NVDAc", "NVIDIA", 900_000, 125),
    createStock("AMZNc", "Amazon", 800_000, 250),
    createStock("GOOGLc", "Alphabet", 700_000, 265),
    createStock("TSLAc", "Tesla", 600_000, 345),
    createStock("AAPLc", "Apple", 500_000, 340),
    createStock("METAc", "Meta", 400_000, 570),
    createStock("LLYc", "Eli Lilly", 300_000, 1350),
    { symbol: "OPENc", name: "OpenAI" },
  ],
  categories: [
    {
      id: "robotics",
      label: "Robotics",
      symbols: ["NVDAc", "AMZNc", "GOOGLc", "TSLAc", "OPENc"],
    },
  ],
};
export const BRIEF =
  "Grow 500 USDC with robotics over 3+ years. Max 20% in any one stock, only stocks with $100K+ liquidity on Base. I'd panic at −20%. Ask before buying.";
