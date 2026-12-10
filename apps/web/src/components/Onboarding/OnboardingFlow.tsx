"use client";

import { useState, useTransition } from "react";

import { STEPS } from "@/constants/onboarding";
import { finishOnboarding, saveOnboarding } from "@/lib/onboarding/actions";

import { ChecksStep } from "./ChecksStep";
import { InterestStep } from "./InterestStep";
import { NameStep } from "./NameStep";
import { OnboardingShell } from "./OnboardingShell";
import { StepStage } from "./StepStage";

type OnboardingFlowProps = {
  initial: { name?: string; interests: string[] };
  region?: string;
  chain: string;
  offeredInterests: { id: string; label: string }[];
};

export function OnboardingFlow({
  initial,
  region,
  chain,
  offeredInterests,
}: OnboardingFlowProps) {
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState(initial.interests);
  const [name, setName] = useState(initial.name ?? "");
  const [pending, startTransition] = useTransition();

  const next = () =>
    setStep(current => Math.min(current + 1, STEPS.length - 1));

  const finish = () => startTransition(() => finishOnboarding());

  return (
    <OnboardingShell
      step={step}
      onBack={() => setStep(current => Math.max(current - 1, 0))}
      onSkip={() => finish()}
      skipping={pending}
    >
      <StepStage step={step}>
        {shown => (
          <>
            {shown === 0 && (
              <InterestStep
                name={initial.name}
                interests={offeredInterests}
                value={interests}
                onChange={setInterests}
                onContinue={() => {
                  startTransition(() => saveOnboarding({ interests }));
                  next();
                }}
              />
            )}
            {shown === 1 && (
              <NameStep
                value={name}
                onChange={setName}
                pending={pending}
                onContinue={() => {
                  startTransition(() => saveOnboarding({ name }));
                  next();
                }}
              />
            )}
            {shown === 2 && (
              <ChecksStep
                region={region}
                chain={chain}
                pending={pending}
                onContinue={() => finish()}
              />
            )}
          </>
        )}
      </StepStage>
    </OnboardingShell>
  );
}
