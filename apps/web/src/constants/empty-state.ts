import type { RouteId } from "@/config/routes";

export type EmptyAction = { route: RouteId; label: string };

export const CREATE_STRATEGY: EmptyAction = {
  route: "newPortfolio",
  label: "Create a strategy",
};

// Ideas to start from: a short name to choose by, and the words the idea box is filled with
export const STARTER_IDEAS = [
  {
    label: "Robotics, 3+ years · max 20% a stock",
    idea: "Grow 500 USDC with robotics over 3+ years. Max 20% in any one stock. I'd panic at −20%. Ask before buying.",
  },
  {
    label: "AI chips, 5 years · avoid oil",
    idea: "Put 1,000 USDC into AI chips for 5 years. No more than 25% in one company. Avoid oil.",
  },
  {
    label: "Protect 500 USDC, 1–3 years",
    idea: "Protect 500 USDC over 1–3 years. I'd panic at −10%. Ask before buying.",
  },
];
