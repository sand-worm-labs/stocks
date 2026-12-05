"use client";

import { useCallback, useEffect, useState } from "react";

import { listBaskets } from "@/lib/baskets/client";
import { listOffers } from "@/lib/invest/client";
import { errorMessage } from "@/lib/strategies/client";
import type { BasketSummary } from "@/types/baskets";
import type { Offer } from "@/types/invest";

// What can be invested in, and the person's own baskets that aren't deployed yet. `refresh` reads both again.
export function useInvestLists() {
  const [offers, setOffers] = useState<Offer[]>();
  const [drafts, setDrafts] = useState<BasketSummary[]>([]);
  const [problem, setProblem] = useState<string>();

  const refresh = useCallback(() => {
    const failed = (error: unknown) => setProblem(errorMessage(error));
    listOffers().then(setOffers).catch(failed);
    listBaskets()
      .then(baskets =>
        setDrafts(baskets.filter(({ status }) => status === "draft"))
      )
      .catch(failed);
  }, []);
  useEffect(refresh, [refresh]);

  return { offers, drafts, problem, refresh };
}
