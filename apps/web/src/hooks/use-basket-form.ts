"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  createBasket,
  deleteBasket,
  getBasket,
  saveBasket,
} from "@/lib/baskets/client";
import {
  BasketForm,
  EMPTY_FORM,
  toForm,
  toInput,
  withAdded,
} from "@/lib/baskets/form";
import { getErrorMessage } from "@/lib/strategies/client";
import type { BasketSuggestion } from "@/types/baskets";

/// The basket being designed: read when it is a saved one, changed on screen, and kept only when saved
export function useBasketForm(id?: string) {
  const router = useRouter();
  const [form, setForm] = useState<BasketForm>(EMPTY_FORM);
  const [beforeAgent, setBeforeAgent] = useState<BasketForm>();
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (!id) return;
    getBasket(id)
      .then(basket => setForm(toForm(basket)))
      .catch((error: unknown) => setProblem(getErrorMessage(error)))
      .finally(() => setIsLoading(false));
  }, [id]);

  const change = (changed: Partial<BasketForm>) =>
    setForm(current => ({ ...current, ...changed }));

  // The person's own name and symbol stay; the agent only fills in the ones they left empty
  const take = (suggestion: BasketSuggestion) => {
    setBeforeAgent(form);
    change({
      name: form.name || suggestion.name,
      symbol: form.symbol || suggestion.symbol,
      weighting: suggestion.weighting,
      symbols: withAdded([], suggestion.symbols),
    });
  };

  const undo =
    beforeAgent &&
    (() => {
      setForm(beforeAgent);
      setBeforeAgent(undefined);
    });

  const save = async () => {
    setIsSaving(true);
    try {
      const input = toInput(form);
      if (id) await saveBasket(id, input);
      else await createBasket(input);
      toast.success("Draft saved");
      router.push("/invest");
    } catch (error) {
      toast.error("Couldn't save it", { description: getErrorMessage(error) });
      setIsSaving(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    try {
      await deleteBasket(id);
      router.push("/invest");
    } catch (error) {
      toast.error("Couldn't delete it", {
        description: getErrorMessage(error),
      });
    }
  };

  return {
    form,
    change,
    take,
    undo,
    save,
    remove,
    isLoading,
    isSaving,
    problem,
  };
}
