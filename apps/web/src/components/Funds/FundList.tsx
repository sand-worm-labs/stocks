"use client";

import { useState } from "react";

import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  FUND_COLUMNS,
  FUND_EMPTY,
  FUND_FILTERS,
  type FundFilter,
} from "@/constants/funds";

import { EmptyList } from "./EmptyList";

export function FundList() {
  const [filter, setFilter] = useState<FundFilter>("all");

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Show"
        options={FUND_FILTERS}
        value={filter}
        onChange={setFilter}
      />
      <EmptyList
        columns={FUND_COLUMNS}
        title={FUND_EMPTY[filter]}
        description="They will be listed here once deploying opens."
      />
    </div>
  );
}
