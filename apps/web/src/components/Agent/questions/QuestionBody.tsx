import { type Draft, readDraft } from "@/lib/agent/questions";
import type { Question } from "@/types/agent";

import { ChoiceInput } from "./ChoiceInput";
import { MoneyInput } from "./MoneyInput";
import { PercentInput } from "./PercentInput";
import { StocksInput } from "./StocksInput";

type QuestionBodyProps = {
  question: Question;
  draft?: Draft;
  balance?: number;
  budget?: number;
  onDraft: (draft: Draft) => void;
};

const textOf = (draft?: Draft) => (typeof draft === "string" ? draft : "");

// The input that fits the question. A new kind of input is a component and a case here.
export function QuestionBody({
  question,
  draft,
  balance,
  budget,
  onDraft,
}: QuestionBodyProps) {
  const { id, prompt, input, recommendation } = question;
  const reading = readDraft(question, draft);
  const error = "error" in reading ? reading.error : undefined;

  switch (input.kind) {
    case "money":
      return (
        <MoneyInput
          label={prompt}
          currency={input.currency}
          min={input.min}
          max={input.max}
          suggestions={input.suggestions}
          balance={balance}
          text={textOf(draft)}
          error={error}
          onText={onDraft}
        />
      );
    case "percent":
      return (
        <PercentInput
          label={prompt}
          suggestions={input.suggestions}
          recommended={recommendation?.value as number | undefined} // a percent question recommends a fraction
          budget={budget}
          text={textOf(draft)}
          error={error}
          onText={onDraft}
        />
      );
    case "choice":
      return (
        <ChoiceInput
          name={id}
          options={input.options}
          allowsOther={input.allowsOther}
          draft={typeof draft === "string" ? draft : undefined}
          recommended={recommendation?.value as string | undefined} // a choice question recommends a value
          onDraft={onDraft}
        />
      );
    case "stocks":
      return (
        <StocksInput
          options={input.options}
          picked={Array.isArray(draft) ? draft : []}
          recommended={(recommendation?.value as string[] | undefined) ?? []} // a stocks question recommends symbols
          onPicked={onDraft}
        />
      );
  }
}
