"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { PiCaretLeft, PiCaretRight, PiX } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import {
  answersFrom,
  type Draft,
  type Drafts,
  initialDrafts,
  readDraft,
} from "@/lib/agent/questions";
import { errorMessage } from "@/lib/strategies/client";
import type { Answer, Question } from "@/types/agent";

import { QuestionBody } from "./QuestionBody";
import { ReviewStep } from "./ReviewStep";

export type QuestionCardProps = {
  questions: Question[];
  balance?: number;
  // Hidden, not gone, so what was picked is still there when it is opened again
  isHidden?: boolean;
  onApply: (answers: Answer[]) => Promise<void>;
  onClose: () => void;
};

const ARROW =
  "hover:bg-hover-bg rounded-md p-1 disabled:pointer-events-none disabled:opacity-30";

const isTyping = (target: EventTarget) =>
  target instanceof HTMLInputElement &&
  ["text", "search"].includes(target.type);

// The agent's questions, one at a time where the message box was, then one look over everything before it is saved
export function QuestionCard({
  questions,
  balance,
  isHidden,
  onApply,
  onClose,
}: QuestionCardProps) {
  const [drafts, setDrafts] = useState<Drafts>(() => initialDrafts(questions));
  const [asked, setAsked] = useState(0);
  const [isSaving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  const hasMoved = useRef(false);

  // Questions settled elsewhere drop off the card, so the place is kept within what is left
  const index = Math.min(asked, questions.length);
  const question = questions[index];
  const reading = question && readDraft(question, drafts[question.id]);
  const canGoOn = !reading || "value" in reading;
  const answers = answersFrom(questions, drafts);
  const budget = answers.find(({ questionId }) => questionId === "budget");

  // Focus follows the question once the person is using the card, and is not taken from them as it first appears
  useEffect(() => {
    if (hasMoved.current) form.current?.focus();
  }, [index]);

  const go = (next: number) => {
    hasMoved.current = true;
    setFailure(undefined);
    setAsked(Math.max(0, Math.min(next, questions.length)));
  };

  const setDraft = (id: string, draft: Draft | undefined) =>
    setDrafts(current => ({ ...current, [id]: draft }));

  const skip = () => {
    if (!question) return;
    setDraft(question.id, undefined);
    go(index + 1);
  };

  const apply = async () => {
    setSaving(true);
    setFailure(undefined);
    try {
      await onApply(answers);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (!question) return void apply();
    if (canGoOn) go(index + 1);
  };

  // Esc closes, and a number picks that row of a choice
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return onClose();
    if (question?.input.kind !== "choice" || isTyping(event.target)) return;
    const option = question.input.options[Number(event.key) - 1];
    if (option) setDraft(question.id, option.value);
  };

  const submitLabel = () => {
    if (question) return index === questions.length - 1 ? "Review" : "Next";
    if (isSaving) return "Saving…";
    return answers.length ? "Apply" : "Skip all";
  };

  return (
    <form
      ref={form}
      hidden={isHidden}
      tabIndex={-1}
      aria-label="Questions from the agent"
      noValidate
      onSubmit={submit}
      onKeyDown={onKeyDown}
      className="animate-fade-up border-border-secondary bg-block-surface dark:border-border-tertiary rounded-2xl border shadow-sm outline-none"
    >
      <header className="flex items-start gap-2 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] font-medium">
            {question ? question.prompt : "Check your answers"}
          </h3>
          <p className="text-ink-400 text-xs">
            {question
              ? (question.recommendation?.reason ?? question.why)
              : "Nothing is saved until you apply it."}
          </p>
        </div>
        <div className="text-ink-400 flex flex-none items-center text-xs">
          <button
            type="button"
            aria-label="Previous question"
            disabled={index === 0}
            onClick={() => go(index - 1)}
            className={ARROW}
          >
            <PiCaretLeft aria-hidden="true" />
          </button>
          <span className="tabular-nums">
            {question ? `${index + 1} of ${questions.length}` : "Review"}
          </span>
          <button
            type="button"
            aria-label="Next question"
            disabled={!question}
            onClick={() => go(index + 1)}
            className={ARROW}
          >
            <PiCaretRight aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Close and type instead"
            onClick={onClose}
            className={`${ARROW} ml-1`}
          >
            <PiX aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="max-h-[45vh] overflow-y-auto px-4 py-3 max-lg:max-h-[30dvh]">
        {question ? (
          <QuestionBody
            key={question.id}
            question={question}
            draft={drafts[question.id]}
            balance={balance}
            budget={budget?.value as number | undefined} // the budget's answer is an amount
            onDraft={draft => setDraft(question.id, draft)}
          />
        ) : (
          <ReviewStep questions={questions} drafts={drafts} onChange={go} />
        )}
        {failure && (
          <p
            role="alert"
            className="mt-2 text-xs text-red-600 dark:text-red-400"
          >
            {failure}
          </p>
        )}
      </div>

      <footer className="border-border-secondary dark:border-border-tertiary flex items-center gap-2 border-t px-4 py-2.5">
        <button
          type="button"
          onClick={onClose}
          className="text-ink-400 hover:text-ink-100 mr-auto text-xs"
        >
          Type instead
        </button>
        {question && (
          <button
            type="button"
            onClick={skip}
            className={buttonVariants({ intent: "outline", size: "compact" })}
          >
            Skip
          </button>
        )}
        <button
          type="submit"
          disabled={!canGoOn || isSaving}
          className={buttonVariants({
            intent: "dark",
            size: "compact",
            className: "disabled:opacity-50",
          })}
        >
          {submitLabel()}
        </button>
      </footer>
    </form>
  );
}
