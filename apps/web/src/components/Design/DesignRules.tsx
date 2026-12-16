import { PiWarningCircle } from "react-icons/pi";

import { ReconnectSandwormButton } from "@/components/SandwormConnect/ReconnectSandwormButton";
import { Fold } from "@/components/Strategy/ModelRules";
import { RuleLine, RuleSlot } from "@/components/Strategy/RuleLines";
import { Card } from "@/components/ui/card";
import { isExitRule } from "@/lib/rules/readings";
import { toRule } from "@/lib/rules/spec";
import type { DesignState } from "@/types/design";
import type { Rule } from "@/types/rules";

function RuleGroup({ title, rules }: { title: string; rules: Rule[] }) {
  if (!rules.length) return null;
  return (
    <Fold title={title} count={rules.length}>
      <ul className="[&>li]:animate-fade-up flex flex-col">
        {rules.map(rule => (
          <RuleLine key={rule.id} rule={rule} />
        ))}
      </ul>
    </Fold>
  );
}

/// The rules the AI has written so far, laid out as the draft's rules are, so the page keeps its shape when the design is done
export function DesignRules({ design }: { design: DesignState }) {
  const { stocks, rules, note, fallback, phase } = design;
  const isWriting = phase === "starting" || phase === "designing";
  const written = rules.map(({ rule }, index) => toRule(rule, index));
  const exits = written.filter(isExitRule);
  const limits = written.filter(rule => !isExitRule(rule));

  return (
    <div
      className="flex flex-col gap-4"
      aria-live="polite"
      aria-busy={isWriting}
    >
      {fallback && (
        <div className="animate-fade-up flex flex-col gap-2">
          <p className="text-ink-400 flex items-center gap-2 text-[13px]">
            <PiWarningCircle aria-hidden="true" className="flex-none" />
            {fallback.reason}
          </p>
          {fallback.fix === "connect-sandworm" && (
            <ReconnectSandwormButton className="ml-6" />
          )}
        </div>
      )}
      {stocks && !stocks.symbols.length && (
        <p className="animate-fade-up text-ink-400 text-[13px]">
          Nothing on Base fits this idea yet.
        </p>
      )}
      {(written.length > 0 || isWriting) && (
        <Card className="flex flex-col gap-3 rounded-[14px] p-4 md:p-6">
          <RuleGroup title="Exits" rules={exits} />
          <RuleGroup title="Limits" rules={limits} />
          {isWriting && (
            <ul>
              <RuleSlot />
            </ul>
          )}
        </Card>
      )}
      {note && (
        <p className="animate-fade-up text-ink-300 text-sm leading-relaxed">
          {note}
        </p>
      )}
    </div>
  );
}
