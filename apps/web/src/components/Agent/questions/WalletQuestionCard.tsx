"use client";

import { useWalletUsdc } from "@/hooks/scaffold-eth/useWalletUsdc";

import { QuestionCard, type QuestionCardProps } from "./QuestionCard";

// The card with what the wallet holds, read as it is drawn and never kept, as it goes stale
export function WalletQuestionCard(props: Omit<QuestionCardProps, "balance">) {
  const { connected, reading } = useWalletUsdc();
  const balance =
    connected && typeof reading === "object" ? reading.balance : undefined;

  return <QuestionCard {...props} balance={balance} />;
}
