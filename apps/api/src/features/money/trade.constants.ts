// Which way a trade goes
export const TRADE_SIDE = { buy: "buy", sell: "sell" } as const;
export type TradeSide = (typeof TRADE_SIDE)[keyof typeof TRADE_SIDE];

// What one line of a strategy's ledger records
export const LEDGER_KIND = {
  deposit: "deposit",
  withdraw: "withdraw",
  buy: "buy",
  sell: "sell",
  fee: "fee",
} as const;
export type LedgerKind = (typeof LEDGER_KIND)[keyof typeof LEDGER_KIND];

// What a wallet can be asked to trade: either side, or everything at once
export const TRADE_ACTION = { ...TRADE_SIDE, close: "close" } as const;
