import type { VaultPlan } from "@/types/invest";

// What the contract will hold and hold to, read before it is signed
export function VaultTerms({
  plan,
  holder,
}: {
  plan: VaultPlan;
  holder: "fund" | "vault";
}) {
  return (
    <div className="bg-hover-bg flex flex-col gap-1.5 rounded-2xl p-4 text-sm dark:bg-white/5">
      <p>
        {plan.stocks.join(", ")} in equal parts, up to {plan.mostUsdc} test USDC
        in all.
      </p>
      {plan.notCarried.length > 0 && (
        <p className="font-medium">
          Not held to by the {holder}: {plan.notCarried.join(", ")}.
        </p>
      )}
      <p className="text-ink-400">Its stocks and rules can never be changed.</p>
    </div>
  );
}
