import { PiWarningCircle } from "react-icons/pi";

import { ResearchFindings } from "@/components/Research/ResearchFindings";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import type { DesignState } from "@/types/design";

import { DesignRuleCard, RuleSlot } from "./DesignRuleCard";

function FocusRow({ focus }: { focus: NonNullable<DesignState["focus"]> }) {
  const chips = [
    { label: "Goal", value: focus.goal },
    { label: "Horizon", value: focus.horizon },
    ...(focus.include.length
      ? [{ label: "Around", value: focus.include.join(", ") }]
      : []),
    ...(focus.avoid.length
      ? [{ label: "Avoiding", value: focus.avoid.join(", ") }]
      : []),
  ];
  return (
    <ul aria-label="What it is for" className="flex flex-wrap gap-2">
      {chips.map(({ label, value }, index) => (
        <li
          key={label}
          style={{ "--index": index } as React.CSSProperties}
          className="animate-fade-up bg-block-surface border-border-secondary dark:border-border-tertiary flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px]"
        >
          <span className="text-ink-400">{label}</span>
          <span className="font-medium">{value}</span>
        </li>
      ))}
    </ul>
  );
}

// The stocks the AI chose on Base, each landing in turn, or a plain word that it found none that fit
function ChosenStocks({
  stocks,
}: {
  stocks: NonNullable<DesignState["stocks"]>;
}) {
  if (!stocks.symbols.length) {
    return (
      <p className="animate-fade-up text-ink-400 text-[13px]">
        Nothing on Base fits this idea yet.
      </p>
    );
  }
  return (
    <section aria-label="Stocks it tests" className="flex flex-col gap-2">
      <ul className="flex flex-wrap gap-2">
        {stocks.symbols.map((symbol, index) => (
          <li
            key={symbol}
            style={{ "--index": index } as React.CSSProperties}
            className="animate-fade-up bg-block-surface border-border-secondary dark:border-border-tertiary flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-[13px] font-medium"
          >
            <StockAvatar symbol={symbol} className="size-6" />
            {symbol}
          </li>
        ))}
      </ul>
      {stocks.reason && (
        <p className="text-ink-400 text-[13px]">{stocks.reason}</p>
      )}
    </section>
  );
}

/// What the AI has written so far: what the strategy is for, its stocks, each rule as it is added, then its note. Where the next rule will
/// land is held while it is still writing.
export function DesignRules({ design }: { design: DesignState }) {
  const { findings, focus, stocks, rules, note, fallback, phase } = design;
  const isWriting = phase === "starting" || phase === "designing";

  return (
    <div
      className="flex flex-col gap-5"
      aria-live="polite"
      aria-busy={isWriting}
    >
      {fallback && (
        <p className="animate-fade-up text-ink-400 flex items-center gap-2 text-[13px]">
          <PiWarningCircle aria-hidden="true" className="flex-none" />
          {fallback}
        </p>
      )}
      <ResearchFindings findings={findings} />
      {focus && <FocusRow focus={focus} />}
      {stocks && <ChosenStocks stocks={stocks} />}
      {(rules.length > 0 || isWriting) && (
        <ol aria-label="Rules" className="flex flex-col gap-2.5">
          {rules.map(({ rule, label }) => (
            <DesignRuleCard key={label} rule={rule} label={label} />
          ))}
          {isWriting && <RuleSlot />}
        </ol>
      )}
      {note && (
        <p className="animate-fade-up text-ink-300 max-w-2xl text-sm leading-relaxed">
          {note}
        </p>
      )}
    </div>
  );
}
