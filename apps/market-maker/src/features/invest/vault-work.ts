// What a vault of the second version needs from its keeper, worked out from what was read

const BPS = 10_000n;
// A high is recorded again once it is this much higher: recording every tick would cost more than it protects
const HIGH_STEP_BPS = 50n;
// How long the vault counts a signal for (`SIGNAL_LIFE`)
const SIGNAL_LIFE_SECONDS = 24n * 3600n;
// A yes is sent again while this much of its life is left, so a missed round or two never lets it run out
const RESEND_SECONDS = 12n * 3600n;

// The signal codes of the vault (`VaultExtras`)
export const SIGNAL_CODE = { buyOpen: 1, sellDue: 2, fallDue: 3 } as const;

export type Signal = {
  canBuy: boolean;
  isSellDue: boolean;
  isFallDue: boolean;
};

// Which of the rules that need a signal a vault has
export type Asked = {
  buyNeedsSignal: boolean;
  sellsOnSignal: boolean;
  fallSellBps: number;
};

export type Answer = { code: number; isYes: boolean };

// Only what the vault has a rule for is sent: every signal costs gas twice
export function answersFor(signal: Signal, asked: Asked): Answer[] {
  const answers: Answer[] = [];
  if (asked.buyNeedsSignal)
    answers.push({ code: SIGNAL_CODE.buyOpen, isYes: signal.canBuy });
  if (asked.sellsOnSignal)
    answers.push({ code: SIGNAL_CODE.sellDue, isYes: signal.isSellDue });
  if (asked.fallSellBps !== 0)
    answers.push({ code: SIGNAL_CODE.fallDue, isYes: signal.isFallDue });
  return answers;
}

// A no takes a while to reach the vault, which still holds the old yes meanwhile: the keeper doesn't buy on it
export const isBuyClosed = (
  signals: (Signal & { token: string })[],
  stock: string
): boolean =>
  signals.some(
    ({ token, canBuy }) =>
      !canBuy && token.toLowerCase() === stock.toLowerCase()
  );

export type HeldSignal = { asOf: bigint; isYes: boolean };

// A no is sent only to take back a yes. It matters even for one that has run out: a sale is not asked for again until the no arrives.
export function isSignalDue(
  held: HeldSignal,
  isYes: boolean,
  now: bigint
): boolean {
  if (!isYes) return held.isYes;
  if (!held.isYes) return true;
  return held.asOf + SIGNAL_LIFE_SECONDS < now + RESEND_SECONDS;
}

export const isNewHigh = (high: bigint, now: bigint): boolean =>
  now * BPS > high * (BPS + HIGH_STEP_BPS);

const least = (...amounts: bigint[]) =>
  amounts.reduce((low, amount) => (amount < low ? amount : low));

export type BuyLimits = {
  owed: bigint;
  cash: bigint;
  // What the owner has OK'd, when the rules ask for it
  approved?: bigint;
  // What can still be put in under a cap on what is invested
  room?: bigint;
};

// The most that can be put into one stock now; the pool's own limit comes after
export function spendable({ owed, cash, approved, room }: BuyLimits): bigint {
  const limits = [owed, cash, approved, room].filter(
    (limit): limit is bigint => limit !== undefined
  );
  const amount = least(...limits);
  return amount > 0n ? amount : 0n;
}
