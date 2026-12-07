import { ApiError, call } from "@/lib/strategies/client";
import type { DesignStep } from "@/types/design";

const toDesignUrl = (strategyId: string) =>
  `/api/strategies/${encodeURIComponent(strategyId)}/design`;

// Each whole line of the body as it arrives. A line split across two chunks is joined first.
async function* readLines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      yield* lines;
    }
    yield pending + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

/// Starts the design of a new strategy, or joins the one going on, and gives each step as the API streams it, from the first. The API checks
/// every step before it is sent, so each line is read as it comes.
export async function* followDesign(
  strategyId: string,
  model: string,
  signal: AbortSignal
): AsyncGenerator<DesignStep> {
  const response = await fetch(toDesignUrl(strategyId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model }),
    signal,
  });
  if (!response.ok || !response.body) {
    const { error } = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new ApiError(
      error ?? "The design couldn't be started",
      response.status
    );
  }

  for await (const line of readLines(response.body)) {
    if (line.trim()) yield JSON.parse(line) as DesignStep;
  }
}

// Ends the AI's part of the design. The stream then finishes it from the idea.
export const stopDesign = (strategyId: string) =>
  call<{ stopped: boolean }>(`${toDesignUrl(strategyId)}/stop`, "POST");
