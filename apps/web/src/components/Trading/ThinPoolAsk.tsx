import { buttonVariants } from "@/components/Button/Button";

// The strategy's liquidity rule stands in the way of a buy: say why, and let the person go ahead all the same
export function ThinPoolAsk({
  reason,
  onAccept,
}: {
  reason: string;
  onAccept: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-xl bg-amber-50 p-3 text-[13px] leading-5 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
    >
      <p>{reason}</p>
      <p className="font-medium">
        Low liquidity can mean a worse price, and trouble selling later. Do you
        still want to buy?
      </p>
      <button
        type="button"
        onClick={onAccept}
        className={buttonVariants({ intent: "outline", size: "compact" })}
      >
        Yes, buy anyway
      </button>
    </div>
  );
}
