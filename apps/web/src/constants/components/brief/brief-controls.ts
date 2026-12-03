import {
  BRIEF_BUDGETS,
  BRIEF_HORIZONS,
  CUSTOM_BUDGET,
  CUSTOM_HORIZON,
  HORIZON_UNITS,
} from "@/constants/brief";
import type { Horizon } from "@/types/brief";

export const BUDGET_OPTIONS = [
  ...BRIEF_BUDGETS.map(value => ({
    value: String(value),
    label: value.toLocaleString("en-US"),
  })),
  { value: CUSTOM_BUDGET, label: "Custom" },
];

export const HORIZON_OPTIONS: {
  value: Horizon | typeof CUSTOM_HORIZON;
  label: string;
}[] = [
  ...BRIEF_HORIZONS.map(value => ({ value, label: value })),
  { value: CUSTOM_HORIZON, label: "Custom" },
];

export const HORIZON_UNIT_OPTIONS = HORIZON_UNITS.map(unit => ({
  value: unit,
  label: `${unit}s`,
}));
