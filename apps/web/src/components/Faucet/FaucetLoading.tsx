import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import { FAUCET_CHAIN } from "@/constants/faucet";

// A ring turning round the coin while the chain is read. It stands as tall as what replaces it, so the window doesn't jump.
export function FaucetLoading() {
  return (
    <div
      role="status"
      className="flex min-h-[19rem] flex-col items-center justify-center gap-4"
    >
      <div className="relative flex size-20 items-center justify-center">
        <span
          aria-hidden="true"
          className="border-border-secondary border-t-primary dark:border-border-tertiary dark:border-t-primary absolute inset-0 rounded-full border-[3px] motion-safe:animate-spin"
        />
        <UsdcMark className="size-11" />
      </div>
      <p className="text-ink-400 text-sm">
        Reading the faucet on {FAUCET_CHAIN.name}…
      </p>
    </div>
  );
}
