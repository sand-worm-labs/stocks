import { TRADING_MODE_LABEL } from "@/constants/portfolio";
import { cn } from "@/lib/utils";
import type { Session } from "@/types/session";

type TradingModeBadgeProps = {
  mode: Session["network"]["mode"];
  long?: boolean;
  className?: string;
};

// Whether the money is real. Testnet trading is amber and dashed, like a practice stamp, so nobody takes it for the real
// thing; trading with a wallet is green.
export function TradingModeBadge({
  mode,
  long,
  className,
}: TradingModeBadgeProps) {
  const testnet = mode === "testnet";

  return (
    <span
      title={
        testnet
          ? "On Base Sepolia, a test network: the USDC has no real value"
          : "Trading with your wallet"
      }
      className={cn(
        "font-tertiary inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[10px] leading-4 font-medium tracking-wide whitespace-nowrap uppercase",
        testnet
          ? "border-dashed border-amber-500/70 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
          : "border-emerald-500/50 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          testnet ? "bg-amber-500" : "bg-emerald-500"
        )}
      />
      {long
        ? testnet
          ? "Testnet trading"
          : "Live trading"
        : TRADING_MODE_LABEL[mode]}
    </span>
  );
}
