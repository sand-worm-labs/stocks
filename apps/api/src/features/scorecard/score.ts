import {
  markOf,
  MEASURES,
  PARTS,
  SCALES,
  TESTABLE_PARTS,
  type Measure,
  type Part,
} from "./scales";

// One company's marks, part by part and overall. A description of what its figures say today for a person to weigh, never a forecast.

// How much each part counts: not at all, once or twice over
export type Weights = Record<Part, number>;

// News is off until the person switches it on, as nothing shows yet that counting it helps
export const DEFAULT_WEIGHTS: Weights = {
  price: 1,
  business: 1,
  value: 1,
  insiders: 1,
  news: 0,
};

// What each news item moves a company from the middle
const NEWS_STEP = 15;

export type ScoreInputs = Partial<Record<Measure, number>> & {
  // People who run the company buying its shares with their own money
  insiderBuyers?: number;
  // Undefined when the news wasn't read, which is not the same as there being none
  news?: { good: number; bad: number };
};

export type Scorecard = {
  // Out of 100. Undefined without a price or an account to go on.
  score?: number;
  parts: Partial<Record<Part, number>>;
};

const average = (marks: number[]) =>
  marks.length
    ? marks.reduce((sum, mark) => sum + mark, 0) / marks.length
    : undefined;

function partOfFigures(part: Part, inputs: ScoreInputs) {
  const marks = MEASURES.flatMap(measure => {
    const figure = inputs[measure];
    if (figure === undefined || SCALES[measure].part !== part) return [];
    return [markOf(measure, figure)];
  });
  return average(marks);
}

// Buying counts for a company. Selling is mostly people paying their bills, so it neither counts for nor against.
const insiderMark = ({ insiderBuyers }: ScoreInputs) =>
  insiderBuyers ? 100 : undefined;

function newsMark({ news }: ScoreInputs) {
  if (!news || (!news.good && !news.bad)) return undefined;
  const mark = 50 + NEWS_STEP * (news.good - news.bad);
  return Math.max(0, Math.min(100, mark));
}

function markPart(part: Part, inputs: ScoreInputs) {
  if (part === "insiders") return insiderMark(inputs);
  if (part === "news") return newsMark(inputs);
  return partOfFigures(part, inputs);
}

// The parts there are, each counted as much as was asked. News and insiders alone say too little to mark a company by.
export function overallOf(
  parts: Partial<Record<Part, number>>,
  weights: Weights
) {
  const counted = PARTS.filter(
    part => parts[part] !== undefined && weights[part] > 0
  );
  const isGrounded = TESTABLE_PARTS.some(part => counted.includes(part));
  if (!isGrounded) return undefined;
  const sum = counted.reduce(
    (total, part) => total + parts[part]! * weights[part],
    0
  );
  const whole = counted.reduce((total, part) => total + weights[part], 0);
  return sum / whole;
}

export function scoreCompany(
  inputs: ScoreInputs,
  weights: Weights = DEFAULT_WEIGHTS
): Scorecard {
  const parts = Object.fromEntries(
    PARTS.flatMap(part => {
      const mark = markPart(part, inputs);
      return mark === undefined ? [] : [[part, mark]];
    })
  ) as Partial<Record<Part, number>>;
  return { score: overallOf(parts, weights), parts };
}
