import { PiLockKey, PiWarningCircleFill } from "react-icons/pi";

import { RuleNumber } from "@/components/Rules/RuleNumber";
import { RULE_STATE } from "@/constants/rules";
import type { AgentBlock } from "@/types/agent";

import { BlockFrame } from "./BlockFrame";

type RulesBlockProps = { block: Extract<AgentBlock, { type: "rules" }> };

export function RulesBlock({ block: { title, note, rules } }: RulesBlockProps) {
  return (
    <BlockFrame
      title={
        <>
          <PiLockKey aria-hidden="true" size={13} />
          {title}
        </>
      }
      aside={note}
    >
      <ol>
        {rules.map(({ id, label, state, detail }) => (
          <li
            key={id}
            data-item
            className="flex items-center justify-between gap-3 px-3 py-1.5 text-[13px]"
          >
            <span className="flex items-center gap-2.5">
              <RuleNumber>{id}</RuleNumber>
              {label}
            </span>
            <span className="flex items-center gap-1.5">
              {detail && <span className="text-ink-400 text-xs">{detail}</span>}
              {state === RULE_STATE.broken && (
                <PiWarningCircleFill
                  aria-label="Can't be met"
                  data-check
                  size={15}
                  className="flex-none text-red-600 dark:text-red-400"
                />
              )}
            </span>
          </li>
        ))}
      </ol>
    </BlockFrame>
  );
}
