"use client";

import { ApiError } from "@/lib/strategies/client";

import { askToConnectSandworm, needsConnect } from "./connect";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// What Sandworm's own API says when it refuses, or what the Stocks API says when it can't ask: either way a sentence for the person
const readReason = (body: unknown) => {
  const { message, error } = (body ?? {}) as {
    message?: unknown;
    error?: unknown;
  };
  const reason = [error, message].find(each => typeof each === "string");
  return typeof reason === "string"
    ? reason
    : "Something went wrong. Try again in a moment";
};

// A refusal as an error; one that says the person has to connect Sandworm again also sends them to do it
function toRefusal(answer: unknown, status: number) {
  const reason = readReason(answer);
  if (needsConnect(status, reason)) askToConnectSandworm();
  return new ApiError(reason, status);
}

// Any call Sandworm's API has, made as the person who is signed in here: `sandwormApi("GET", "/workspaces")`. The Stocks API passes it on with
// their login on Sandworm, so what they can do here is what they can do in Sandworm.
export async function callSandwormApi<T>(
  method: Method,
  path: string,
  body?: unknown
): Promise<T> {
  const hasBody = body !== undefined && method !== "GET" && method !== "DELETE";
  const response = await fetch(
    `/api/sandworm/api${path.startsWith("/") ? path : `/${path}`}`,
    {
      method,
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(body) : undefined,
    }
  );
  const answer: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw toRefusal(answer, response.status);
  return answer as T;
}

// A GraphQL query or mutation on Sandworm. GraphQL says its errors inside a 200, so they are thrown here as one.
export async function callSandwormGraphql<T>(
  query: string,
  variables: Record<string, unknown> = {}
): Promise<T> {
  const answer = await call<{ data?: T; errors?: { message: string }[] }>(
    "/api/sandworm/graphql",
    { query, variables }
  );
  if (answer.errors?.length || !answer.data)
    throw new ApiError(
      answer.errors?.map(({ message }) => message).join("; ") ??
        "Sandworm sent nothing back",
      502
    );
  return answer.data;
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const answer: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw toRefusal(answer, response.status);
  return answer as T;
}
