import type { IconType } from "react-icons";
import {
  PiCalendarCheck,
  PiCalendarDots,
  PiChartPieSlice,
  PiCoins,
  PiDrop,
  PiFunnel,
  PiHand,
  PiHourglass,
  PiReceipt,
  PiShieldCheck,
  PiTag,
  PiTrendDown,
  PiTrendUp,
  PiVault,
} from "react-icons/pi";

import { RULE_TYPE } from "@/constants/rules";
import type { RuleSpec } from "@/lib/rules/spec";

const ICON: Record<RuleSpec["type"], IconType> = {
  [RULE_TYPE.budget]: PiCoins,
  [RULE_TYPE.maxWeight]: PiChartPieSlice,
  [RULE_TYPE.minLiquidity]: PiDrop,
  [RULE_TYPE.approval]: PiHand,
  [RULE_TYPE.stopLoss]: PiTrendDown,
  [RULE_TYPE.takeProfit]: PiTrendUp,
  [RULE_TYPE.portfolioStop]: PiShieldCheck,
  [RULE_TYPE.condition]: PiFunnel,
  [RULE_TYPE.schedule]: PiCalendarDots,
  [RULE_TYPE.maxPerBuy]: PiReceipt,
  [RULE_TYPE.maxInvested]: PiVault,
  [RULE_TYPE.limitBuy]: PiTag,
  [RULE_TYPE.buyDip]: PiTrendDown,
  [RULE_TYPE.buyWhen]: PiFunnel,
  [RULE_TYPE.trailingStop]: PiShieldCheck,
  [RULE_TYPE.limitSell]: PiTag,
  [RULE_TYPE.minHold]: PiHourglass,
  [RULE_TYPE.sellBy]: PiCalendarCheck,
  [RULE_TYPE.sellWhen]: PiFunnel,
  [RULE_TYPE.sellOnFall]: PiTrendDown,
};

// What each kind of rule is for, said under it while the person watches it being added
const PURPOSE: Record<RuleSpec["type"], string> = {
  [RULE_TYPE.budget]: "How much it invests",
  [RULE_TYPE.maxWeight]: "Keeps one stock from taking over",
  [RULE_TYPE.minLiquidity]: "Only stocks that are easy to trade",
  [RULE_TYPE.approval]: "You say yes before each buy",
  [RULE_TYPE.stopLoss]: "Tells you to sell a stock that falls this far",
  [RULE_TYPE.takeProfit]: "Tells you to sell a stock that rises this far",
  [RULE_TYPE.portfolioStop]: "Tells you to step out if it all falls this far",
  [RULE_TYPE.condition]: "Holds back buying",
  [RULE_TYPE.schedule]: "Buys only on these days",
  [RULE_TYPE.maxPerBuy]: "The most one buy may put in",
  [RULE_TYPE.maxInvested]: "The most put in altogether",
  [RULE_TYPE.limitBuy]: "Buys it at this price or less",
  [RULE_TYPE.buyDip]: "Buys only after a fall",
  [RULE_TYPE.buyWhen]: "Buys only while this holds",
  [RULE_TYPE.trailingStop]: "Tells you to sell after a fall from the high",
  [RULE_TYPE.limitSell]: "Tells you to sell at this price",
  [RULE_TYPE.minHold]: "Shows how long you have held",
  [RULE_TYPE.sellBy]: "Tells you to sell by this date",
  [RULE_TYPE.sellWhen]: "Tells you to sell when this holds",
  [RULE_TYPE.sellOnFall]: "Tells you to sell after a fall over these days",
};

/// One rule the AI has just added, landing on the canvas
export function DesignRuleCard({
  rule,
  label,
}: {
  rule: RuleSpec;
  label: string;
}) {
  const Icon = ICON[rule.type];
  return (
    <li className="animate-fade-up border-border-secondary bg-block-surface dark:border-border-tertiary flex items-center gap-3 rounded-xl border px-4 py-3 shadow-sm">
      <span className="bg-hover-bg text-ink-300 flex size-9 flex-none items-center justify-center rounded-lg dark:bg-white/5">
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] font-medium">{label}</span>
        <span className="text-ink-400 text-[13px]">{PURPOSE[rule.type]}</span>
      </span>
    </li>
  );
}

/// Where the next rule will land, while the AI is still writing
export function RuleSlot() {
  return (
    <li
      aria-hidden="true"
      className="border-border-secondary dark:border-border-tertiary flex items-center gap-3 rounded-xl border border-dashed px-4 py-3"
    >
      <span className="skeleton size-9 flex-none rounded-lg" />
      <span className="flex flex-1 flex-col gap-2">
        <span className="skeleton h-3 w-40 rounded" />
        <span className="skeleton h-2.5 w-56 rounded" />
      </span>
    </li>
  );
}
