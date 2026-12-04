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

async function ask(
  apiKey: string,
  path: string,
  body: object,
  call: typeof fetch
) {
  const response = await call(`${EXA_URL}${path}`, {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(WEB_SEARCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Exa answered ${response.status}`);

  const answered: unknown = await response.json();
  const { results } = answerSchema.parse(answered);
  return results;
}

export const searchExa = (apiKey: string, query: string, call = fetch) =>
  ask(
    apiKey,
    "/search",
    {
      query,
      numResults: EXA_RESULTS,
      contents: { text: { maxCharacters: EXA_RESULT_CHARS } },
    },
    call
  );

export const readWithExa = (apiKey: string, url: string, call = fetch) =>
  ask(
    apiKey,
    "/contents",
    { urls: [url], text: { maxCharacters: EXA_PAGE_CHARS } },
    call
  );

// Exa's Deep Search: it words the question several ways and searches again by itself, which takes a few seconds more
export const searchExaDeeply = (apiKey: string, query: string, call = fetch) =>
  ask(
    apiKey,
    "/search",
    {
      query,
      type: "deep",
      numResults: EXA_RESULTS,
      contents: { text: { maxCharacters: EXA_RESULT_CHARS } },
    },
    call
  );
