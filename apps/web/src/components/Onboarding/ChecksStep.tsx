"use client";

import { PiInfo } from "react-icons/pi";

import { RegionCheckRow } from "@/components/Region/RegionCheckRow";
import { UsdcCheckRow } from "@/components/scaffold-eth/UsdcCheckRow";
import { WalletCheckRow } from "@/components/scaffold-eth/WalletCheckRow";
import { Tooltip } from "@/components/Tooltip/Tooltip";
import { Card } from "@/components/ui/card";

import { ContinueButton } from "./ContinueButton";
import { StepHeading } from "./StepHeading";

type ChecksStepProps = {
  region?: string;
  chain: string;
  pending: boolean;
  onContinue: () => void;
};

export function ChecksStep({
  region,
  chain,
  pending,
  onContinue,
}: ChecksStepProps) {
  return (
    <div className="flex w-full max-w-4xl flex-col items-center gap-6">
      <StepHeading
        title={
          <span className="inline-flex items-center gap-3">
            Can you trade tokenized stocks?
            <Tooltip
              title="Three quick checks, so you don't test an idea you can't trade."
              side="top"
              wide
            >
              <button
                type="button"
                aria-label="Why these checks"
                className="text-ink-300 hover:text-ink-100 transition-colors"
              >
                <PiInfo size={20} aria-hidden="true" />
              </button>
            </Tooltip>
          </span>
        }
      />
      <Card className="w-full max-w-xl">
        <RegionCheckRow region={region} />
        <WalletCheckRow chain={chain} />
        <UsdcCheckRow />
      </Card>
      <div className="flex flex-col items-center gap-3">
        <ContinueButton onClick={onContinue} disabled={!region || pending} />
        <p className="text-ink-400 text-center text-sm">
          Buying uses test USDC from your wallet on Base Sepolia, a test
          network, so no real money is at risk.
        </p>
      </div>
    </div>
  );
}
