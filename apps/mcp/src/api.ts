// What went wrong, in words an agent can act on, and whether the app said it (a refusal) or it is ours (the app couldn't be reached)
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
  }
}

// The longest one call to the app is waited for. A little under the minute an MCP client waits for a tool, so it is this server
// that stops it and says so.
const CALL_WAIT_MS = 55_000;

const TOOK_TOO_LONG =
  "That took too long, so it was stopped. The app may still finish it: check how things stand before trying again.";
export const CALLER_LEFT = "Stopped, as the request was cancelled.";

export type Api = {
  get(path: string): Promise<unknown>;
  post(path: string, body?: unknown): Promise<unknown>;
  patch(path: string, body: unknown): Promise<unknown>;
  put(path: string, body: unknown): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

type Connection = {
  baseUrl: string;
  token: string;
  fetchImpl: typeof fetch;
  // Aborted when whoever asked has gone, so nothing is waited for on their behalf
  callerLeft?: AbortSignal;
};
type Request = { method: string; path: string; body?: unknown };

async function sendRequest(
  { baseUrl, token, fetchImpl, callerLeft }: Connection,
  { method, path, body }: Request
) {
  const tooLong = AbortSignal.timeout(CALL_WAIT_MS);
  const signal = callerLeft ? AbortSignal.any([tooLong, callerLeft]) : tooLong;
  try {
    return await fetchImpl(new URL(path, baseUrl), {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    if (callerLeft?.aborted) throw new ApiError(CALLER_LEFT);
    if (tooLong.aborted) throw new ApiError(TOOK_TOO_LONG);
    throw new ApiError("The Sandworm Stocks app could not be reached");
  }
}

async function readAnswer(response: Response) {
  const answer = (await response.json().catch(() => undefined)) as
    { error?: string } | undefined;
  if (response.ok) return answer;
  throw new ApiError(
    answer?.error ?? `The app answered ${response.status}`,
    response.status
  );
}

// The Sandworm Stocks app, called as the agent's person. The agent's own token goes on to the app untouched: the app decides who it is for
// and what it may do, so nothing here is a second set of rules that could disagree with the app's.
export function createApi(
  baseUrl: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
  callerLeft?: AbortSignal
): Api {
  const connection = { baseUrl, token, fetchImpl, callerLeft };
  async function call(method: string, path: string, body?: unknown) {
    const response = await sendRequest(connection, { method, path, body });
    return readAnswer(response);
  }

  return {
    get: path => call("GET", path),
    post: (path, body) => call("POST", path, body ?? {}),
    patch: (path, body) => call("PATCH", path, body),
    put: (path, body) => call("PUT", path, body),
    delete: path => call("DELETE", path),
  };
}
