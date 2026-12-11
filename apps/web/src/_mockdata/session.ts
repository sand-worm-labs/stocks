import type { Session } from "@/types/session";

export const sessionMockData: Session = {
  user: {},
  network: { mode: "testnet", chain: "Base Sepolia" },
  onboarded: false,
  welcomePending: false,
  interests: [],
  now: "2026-11-20T14:20:00",
};
