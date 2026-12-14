"use client";

import { useEffect, useState } from "react";

import { readMeasures } from "@/lib/playbook/client";
import { writeWeights } from "@/lib/playbook/parts";
import type { ScoreWeights, StockMeasures } from "@/types/playbook";

// What the API says of these stocks, read again when the list or what counts changes. The last answer stays up while the next is read.
export function useMeasures(
  symbols: string[],
  weights: Partial<ScoreWeights> = {}
) {
  const [measures, setMeasures] = useState<StockMeasures>();
  const [hasFailed, setHasFailed] = useState(false);
  const asked = symbols.join(",");
  const weighting = writeWeights(weights);

  useEffect(() => {
    // An answer to an earlier question must not land on top of a later one
    let isStale = false;
    readMeasures(asked.split(","), weighting)
      .then(found => !isStale && setMeasures(found))
      .catch(() => !isStale && setHasFailed(true));
    return () => {
      isStale = true;
    };
  }, [asked, weighting]);

  return { measures, hasFailed };
}
