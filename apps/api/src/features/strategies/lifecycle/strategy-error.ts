// What went wrong, with the HTTP status the API answers with. The message is safe to show the person.
export class StrategyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 404 | 409 | 422 | 503 | 504
  ) {
    super(message);
  }
}

// A step that was made from a read that is out of date: the strategy was saved by another step in between. The person can do it again.
export class StrategyConflict extends StrategyError {
  constructor() {
    super("It changed while you were working on it. Try again", 409);
  }
}

// A buy the strategy's liquidity rule stops, and nothing else does: the person may say they still want it. The code is how the app knows to ask.
export class ThinPoolError extends StrategyError {
  readonly code = "thin-pool";

  constructor(message: string) {
    super(message, 409);
  }
}

// A buy the strategy's rules allow only later, such as on a dip or once a price is past a level: the cash can wait in the strategy's
// vault, which buys each stock as soon as its rule allows. The code is how the app knows to offer that.
export class WaitForRulesError extends StrategyError {
  readonly code = "waits-for-rules";

  constructor(message: string) {
    super(message, 409);
  }
}
