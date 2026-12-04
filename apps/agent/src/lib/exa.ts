import { z } from "zod";

import {
  EXA_PAGE_CHARS,
  EXA_RESULT_CHARS,
  EXA_RESULTS,
  EXA_URL,
  WEB_SEARCH_TIMEOUT_MS,
} from "../constants";

// What is asked of Exa. The key goes in a header, so it is never in an address or an error.

const resultSchema = z.object({
  url: z.string(),
  title: z.string().nullish(),
  publishedDate: z.string().nullish(),
  text: z.string().nullish(),
});
const answerSchema = z.object({ results: z.array(resultSchema) });

export type ExaResult = z.infer<typeof resultSchema>;

// `call` is a test's stand-in, and `signal` ends the request with the work it is part of
export type Asking = { call?: typeof fetch; signal?: AbortSignal };

async function ask(
  apiKey: string,
  path: string,
  body: object,
  { call = fetch, signal }: Asking
) {
  const tooLong = AbortSignal.timeout(WEB_SEARCH_TIMEOUT_MS);
  const response = await call(`${EXA_URL}${path}`, {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, tooLong]) : tooLong,
  });
  if (!response.ok) throw new Error(`Exa answered ${response.status}`);

  const answered: unknown = await response.json();
  const { results } = answerSchema.parse(answered);
  return results;
}

export const searchExa = (apiKey: string, query: string, asking: Asking = {}) =>
  ask(
    apiKey,
    "/search",
    {
      query,
      numResults: EXA_RESULTS,
      contents: { text: { maxCharacters: EXA_RESULT_CHARS } },
    },
    asking
  );

export const readWithExa = (apiKey: string, url: string, asking: Asking = {}) =>
  ask(
    apiKey,
    "/contents",
    { urls: [url], text: { maxCharacters: EXA_PAGE_CHARS } },
    asking
  );

// Exa's Deep Search: it words the question several ways and searches again by itself, which takes a few seconds more
export const searchExaDeeply = (
  apiKey: string,
  query: string,
  asking: Asking = {}
) =>
  ask(
    apiKey,
    "/search",
    {
      query,
      type: "deep",
      numResults: EXA_RESULTS,
      contents: { text: { maxCharacters: EXA_RESULT_CHARS } },
    },
    asking
  );
