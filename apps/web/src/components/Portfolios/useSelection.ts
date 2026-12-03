"use client";

import { useState } from "react";

import type { Portfolio } from "@/types/portfolios";

// Which strategies are ticked. Only ones on show count, so a filter or search never leaves a hidden one to be deleted.
export function useSelection(shown: Portfolio[]) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const selectable = shown.filter(({ own }) => own);
  const selected = selectable.filter(({ id }) => ids.has(id));
  const isSelected = ({ id }: Portfolio) => ids.has(id);

  const select = (portfolios: Portfolio[], isChecked: boolean) =>
    setIds(current => {
      const next = new Set(current);
      for (const { id } of portfolios) {
        if (isChecked) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const clear = () => setIds(new Set());

  return { selectable, selected, isSelected, select, clear };
}

export type Selection = ReturnType<typeof useSelection>;
