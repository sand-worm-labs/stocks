export const SANDWORM_APP_URL = "https://app.sandwormlab.xyz/";

export const AGENT_PROMPTS = [
  "Cap each stock at 15%",
  "Swap Tesla for Apple",
  "Add a fifth stock",
  "Keep half of it in cash",
  "What would a worst drop of −10% look like?",
] as const;

export const BRIEF_PROMPTS = [
  "Buy $100 of Nvidia and Apple",
  "Buy and hold Tesla with 200 USDC",
  "Buy Apple and Microsoft, max 50% in each",
  "Big tech, equal weight, I'd panic at −20%",
] as const;
