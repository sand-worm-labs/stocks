"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { PiArrowRight, PiCheckBold, PiSparkleFill } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import {
  toAnswers,
  type Draft,
  type Drafts,
  createInitialDrafts,
  readDraft,
} from "@/lib/agent/questions";
import { getErrorMessage } from "@/lib/strategies/client";
import { cn } from "@/lib/utils";
import type { Answer, Question } from "@/types/agent";

import { QuestionBody } from "./QuestionBody";
import { QuestionHeader } from "./QuestionHeader";
import { ReviewStep } from "./ReviewStep";
import { BRAND_FILL } from "./styles";

export type QuestionCardProps = {
  questions: Question[];
  balance?: number;
  // Shut, not gone: the card stays mounted, so what was picked is still there when it is opened again
  isOpen?: boolean;
  onApply: (answers: Answer[]) => Promise<void>;
  onClose: () => void;
};

const isTyping = (target: EventTarget) =>
  target instanceof HTMLInputElement &&
  ["text", "search"].includes(target.type);

// The agent's questions as a card in the conversation, one at a time, then one look over everything before it is saved
export function QuestionCard({
  questions,
  balance,
  isOpen = true,
  onApply,
  onClose,
}: QuestionCardProps) {
  const [drafts, setDrafts] = useState<Drafts>(() =>
    createInitialDrafts(questions)
  );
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
  const answers = toAnswers(questions, drafts);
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
      setFailure(getErrorMessage(error));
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

  // Esc shuts the card, and a number picks that row of a choice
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

  const choices =
    question?.input.kind === "choice" ? question.input.options.length : 0;
  const reason = question?.recommendation?.reason;
  const SubmitIcon = question ? PiArrowRight : PiCheckBold;

  // Hidden when shut, not removed, so what was picked is still there when it is opened again
  return (
    <section
      hidden={!isOpen}
      className="border-border-secondary bg-block-surface dark:border-border-tertiary flex-none overflow-hidden rounded-3xl border"
    >
      <div aria-hidden="true" className={cn("h-1", BRAND_FILL)} />
      <form
        ref={form}
        tabIndex={-1}
        aria-label="Questions from the agent"
        noValidate
        onSubmit={submit}
        onKeyDown={onKeyDown}
        // A wash of the same colours behind who is asking, fading out before the answers
        className="flex flex-col bg-linear-to-b from-[#9b5cff]/10 to-transparent to-35% outline-none"
      >
        <QuestionHeader
          index={index}
          total={questions.length}
          onGo={go}
          onClose={onClose}
        />

        <div className="px-5 py-4">
          {/* Keyed, so each question slides in as it comes */}
          <div key={question?.id ?? "review"} className="animate-panel">
            <h3 className="text-lg leading-tight tracking-tight text-balance">
              {question ? question.prompt : "Check your answers"}
            </h3>
            <p className="text-ink-400 mt-1.5 mb-4 flex gap-1.5 text-[13px]">
              {reason && (
                <PiSparkleFill
                  aria-hidden="true"
                  className="text-mark mt-0.5 flex-none"
                />
              )}
              <span>
                {question
                  ? (reason ?? question.why)
                  : "Nothing is saved until you apply it."}
              </span>
            </p>
            {question ? (
              <QuestionBody
                question={question}
                draft={drafts[question.id]}
                balance={balance}
                budget={budget?.value as number | undefined} // the budget's answer is an amount
                onDraft={draft => setDraft(question.id, draft)}
              />
            ) : (
              <ReviewStep questions={questions} drafts={drafts} onChange={go} />
            )}
          </div>
          {failure && (
            <p
              role="alert"
              className="mt-3 text-xs text-red-600 dark:text-red-400"
            >
              {failure}
            </p>
          )}
        </div>

        <footer className="flex items-center gap-2 px-5 pb-4">
          <div className="text-ink-400 mr-auto flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={onClose}
              className="hover:text-ink-100 transition-colors"
            >
              Type instead
            </button>
            {choices > 0 && (
              <span className="hidden sm:inline">
                or press 1–{choices} to pick
              </span>
            )}
          </div>
          {question && (
            <button
              type="button"
              onClick={skip}
              className={buttonVariants({
                intent: "outline",
                size: "compact",
                className: "px-5",
              })}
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
              className: cn(
                // The dark intent says black text on dark pages, which these colours need white on
                "group font-medium text-white enabled:hover:opacity-90 disabled:opacity-40 dark:text-white",
                BRAND_FILL
              ),
            })}
          >
            {submitLabel()}
            <SubmitIcon
              aria-hidden="true"
              className="transition-transform group-enabled:group-hover:translate-x-0.5"
            />
          </button>
        </footer>
      </form>
    </section>
  );
}
