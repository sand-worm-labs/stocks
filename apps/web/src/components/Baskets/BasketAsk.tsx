"use client";

import { useState } from "react";
import { PiCircleNotch } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { Card } from "@/components/ui/card";
import { SparkleAI } from "@/components/ui/sparkle-ai";
import { suggestBasket } from "@/lib/baskets/client";
import { getErrorMessage } from "@/lib/strategies/client";
import type { BasketSuggestion } from "@/types/baskets";

type BasketAskProps = {
  current: string[];
  onSuggestion: (suggestion: BasketSuggestion) => void;
  // Puts back what the basket held before the agent's last change
  onUndo?: () => void;
};

export function BasketAsk({ current, onSuggestion, onUndo }: BasketAskProps) {
  const [request, setRequest] = useState("");
  const [note, setNote] = useState<string>();
  const [isAsking, setIsAsking] = useState(false);

  const ask = async () => {
    setIsAsking(true);
    setNote(undefined);
    try {
      const suggestion = await suggestBasket(request.trim(), current);
      setNote(suggestion.note);
      // A choice of nothing leaves the basket as it is
      if (suggestion.symbols.length) onSuggestion(suggestion);
      setRequest("");
    } catch (error) {
      toast.error("The agent couldn't choose", {
        description: getErrorMessage(error),
      });
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <Card raised className="flex flex-col gap-3 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-base font-medium">
        <SparkleAI size={22} />
        Ask the agent
      </h2>
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={event => {
          event.preventDefault();
          void ask();
        }}
      >
        <input
          type="text"
          value={request}
          onChange={event => setRequest(event.target.value)}
          aria-label="What should the basket hold?"
          placeholder={
            current.length
              ? "Change it: take out banks, keep the 50 most liquid…"
              : "100 AI stocks, every healthcare stock, the 500 most liquid…"
          }
          maxLength={4000}
          className="bg-block-surface border-field focus:border-primary placeholder:text-ink-300 h-11 w-full min-w-0 shrink-0 rounded-2xl border px-4 text-sm outline-none sm:flex-1 sm:shrink"
        />
        <button
          type="submit"
          disabled={isAsking || !request.trim()}
          aria-busy={isAsking}
          className={buttonVariants({
            intent: "dark",
            size: "compact",
            className: "h-11 disabled:opacity-50",
          })}
        >
          {isAsking && (
            <PiCircleNotch aria-hidden="true" className="animate-spin" />
          )}
          {isAsking ? "Choosing" : "Ask"}
        </button>
      </form>
      {note && (
        <p role="status" className="text-ink-400 text-sm">
          {note}{" "}
          {onUndo && (
            <button
              type="button"
              onClick={() => {
                onUndo();
                setNote(undefined);
              }}
              className="text-link font-medium"
            >
              Undo
            </button>
          )}
        </p>
      )}
    </Card>
  );
}
