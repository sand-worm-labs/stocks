import type {
  BRIEF_GOALS,
  BRIEF_HORIZONS,
  HORIZON_UNITS,
} from "@/constants/brief";

export type Goal = (typeof BRIEF_GOALS)[number];
export type Horizon = (typeof BRIEF_HORIZONS)[number];
export type HorizonUnit = (typeof HORIZON_UNITS)[number];

// Where in the brief's text something was read, so that changing it can change those words and no others
export type Span = { start: number; end: number };

export type Found<T> = { value: T; span: Span };

export type NamedList = {
  items: string[];
  hits: { item: string; span: Span }[];
  clause?: { list: Span; whole: Span; items: string[] };
};

export type BriefFields = {
  // The first goal, for what only needs one. A goal the presets don't cover is written as "Goal: buy the dip" and read back as `isCustom`.
  goal?: Found<string> & { isCustom: boolean };
  // Every goal, in order. More than one is written as one clause: "Goal: Growth, Income and buy the dip."
  goals: string[];
  goalClause?: { list: Span; whole: Span };
  // `phrase` is the words as written, so a horizon that is not a preset ("2 weeks") can be shown as it is
  horizon?: Found<Horizon> & { phrase: string };
  // The fall that would make the person sell, in percent: 20 is −20%
  loss?: Found<number>;
  budget?: Found<number>;
  maxPerStock?: Found<number>;
  minLiquidity?: number;
  askBeforeBuying: boolean;
  include: NamedList;
  avoid: NamedList;
};

type BriefStatus =
  | "empty"
  | "unreadable"
  | "unrealistic"
  | "needs-answers"
  | "ready";

export type BriefIssue = {
  kind: "unrealistic" | "conflict";
  message: string;
  fixes: string[];
};

export type MissingField = "goal" | "horizon" | "loss" | "budget";

export type BriefAnalysis = {
  status: BriefStatus;
  fields: BriefFields;
  issues: BriefIssue[];
  missing: MissingField[];
};

export type BriefChange =
  | { field: "goal"; value: Goal }
  | { field: "goals"; items: string[] }
  | { field: "horizon"; value: Horizon }
  | { field: "horizon-custom"; amount: number; unit: HorizonUnit }
  | { field: "loss"; value: number }
  | { field: "budget"; value: number }
  | { field: "include"; items: string[] }
  | { field: "avoid"; items: string[] };

export type BriefQuestion = {
  text: string;
  hint: string;
  answers: { label: string; change: BriefChange }[];
};
