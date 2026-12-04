import { PiWarningCircle } from "react-icons/pi";

import { ResearchFindings } from "@/components/Research/ResearchFindings";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import type { DesignState } from "@/types/design";

import { DesignRuleCard, RuleSlot } from "./DesignRuleCard";

// The dotted ground the design is drawn on, the same as the rules diagram it becomes
const CANVAS =
  "border-border-secondary dark:border-border-tertiary relative flex min-h-[26rem] flex-col gap-5 rounded-2xl border p-5 [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]";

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

/// The space the AI fills while the person watches: blank at first, then what the strategy is for, then each rule as it is added, then its
/// note. Where the next rule will land is held while it is still writing.
export function DesignCanvas({ design }: { design: DesignState }) {
  const { findings, focus, stocks, rules, note, fallback, phase } = design;
  const isWriting = phase === "starting" || phase === "designing";
  const isEmpty = !findings.length && !focus && !rules.length;

  return (
    <div className={CANVAS} aria-live="polite" aria-busy={isWriting}>
      {isEmpty && isWriting && (
        <p className="text-ink-400 animate-fade-up m-auto text-sm">
          Your strategy will take shape here
        </p>
      )}
      {fallback && (
        <p className="animate-fade-up text-ink-400 flex items-center gap-2 text-[13px]">
          <PiWarningCircle aria-hidden="true" className="flex-none" />
          {fallback}
        </p>
      )}
      <ResearchFindings findings={findings} />
      {focus && <FocusRow focus={focus} />}
      {stocks && <ChosenStocks stocks={stocks} />}
      {(rules.length > 0 || (focus && isWriting)) && (
        <ol aria-label="Rules" className="flex flex-col gap-2.5">
          {rules.map(({ rule, label }) => (
            <DesignRuleCard key={label} rule={rule} label={label} />
          ))}
          {isWriting && focus && <RuleSlot />}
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
