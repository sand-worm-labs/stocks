"use client";

import { CheckRow } from "@/components/Check/CheckRow";
import { GetTestUsdcButton } from "@/components/scaffold-eth/GetTestUsdcButton";
import { useWalletUsdc } from "@/hooks/scaffold-eth/useWalletUsdc";
import { formatAmount } from "@/lib/format";

import { SwitchNetworkButton } from "./SwitchNetworkButton";

type Row = {
  status: "pass" | "warn";
  title: string;
  description: string;
  faucet?: boolean;
  needsNetworkSwitch?: boolean;
};

export function UsdcCheckRow() {
  const { connected, chain, onUnsupportedNetwork, reading, isWaiting } =
    useWalletUsdc();
  let row: Row;

  if (isWaiting) {
    row = {
      status: "warn",
      title: "USDC to spend: …",
      description: "Checking your wallet.",
    };
  } else if (!connected) {
    row = {
      status: "warn",
      title: "USDC to spend: —",
      description: "Connect a wallet to see what you have to spend.",
    };
  } else if (onUnsupportedNetwork || !chain) {
    // `connected` means the wallet knows its network, so reaching here is a network we don't support
    row = {
      status: "warn",
      title: "USDC to spend: —",
      description: "Switch your wallet to Base or Base Sepolia.",
      needsNetworkSwitch: true,
    };
  } else if (reading === "loading") {
    row = {
      status: "warn",
      title: "USDC to spend: …",
      description: `Checking your wallet on ${chain.name}.`,
    };
  } else if (reading === "failed") {
    row = {
      status: "warn",
      title: "USDC to spend: —",
      description: `Couldn't read your USDC on ${chain.name}. Try again in a moment.`,
    };
  } else if (reading.balance > 0) {
    row = {
      status: "pass",
      title: `USDC to spend: ${formatAmount(reading.balance)}`,
      description: `In your wallet on ${chain.name}.`,
    };
  } else {
    row = {
      status: "warn",
      title: "USDC to spend: 0",
      description: chain.testnet
        ? "Claim free test USDC to buy with (the network fee takes a little test ETH)."
        : "Add USDC to your wallet to buy.",
      faucet: chain.testnet,
    };
  }

  return (
    <CheckRow
      status={row.status}
      title={row.title}
      description={row.description}
      action={
        row.faucet ? (
          <GetTestUsdcButton />
        ) : row.needsNetworkSwitch ? (
          <SwitchNetworkButton />
        ) : null
      }
    />
  );
}
