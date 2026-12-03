// What went wrong, with the HTTP status the API answers with. The message is safe to show the person.
export class StrategyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 404 | 409 | 422 | 503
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
