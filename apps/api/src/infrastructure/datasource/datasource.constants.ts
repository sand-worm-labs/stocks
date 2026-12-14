export const YAHOO_URL = "https://query1.finance.yahoo.com/v8/finance/chart";
export const YAHOO_SEARCH_URL =
  "https://query2.finance.yahoo.com/v1/finance/search";
export const COINBASE_STOCKS_URL =
  "https://api.coinbase.com/v1/tokenized-stocks";
export const COINGECKO_URL = "https://api.coingecko.com/api/v3";
// The list of tickers is on the SEC's website; what each company filed is on its data host
export const SEC_URL = "https://www.sec.gov";
export const SEC_DATA_URL = "https://data.sec.gov";
export const CURRENTS_URL = "https://api.currentsapi.services/v1";
export const NEWSDATA_URL = "https://newsdata.io/api/1";
export const GDELT_URL = "https://api.gdeltproject.org/api/v2/doc/doc";
export const OPENROUTER_CHAT_URL =
  "https://openrouter.ai/api/v1/chat/completions";
export const DEXSCREENER_URL = "https://api.dexscreener.com/tokens/v1/base";

/// What the services call the outside with, so a test can stand in for the internet
export const MARKET_FETCH = Symbol("MARKET_FETCH");
