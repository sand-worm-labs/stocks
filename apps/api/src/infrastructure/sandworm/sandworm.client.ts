import { Logger } from "@nestjs/common";

import { ResearchFailure } from "@/features/research/research-failure";
import { SANDWORM_WEB_URL } from "@/features/research/sandworm-link";

export class SandwormError extends ResearchFailure {
  constructor(
    message: string,
    // What Sandworm answered, when it did: 401 means the person has to connect Sandworm again
    readonly status?: number
  ) {
    super(message);
  }
}

const logger = new Logger("Sandworm");

// The connection was never made, so nothing was sent and asking again can't do anything twice
const NEVER_CONNECTED = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

// Why a `fetch` failed, which it keeps one level down
const getErrorCode = (error: unknown) =>
  (error as { cause?: { code?: string } } | undefined)?.cause?.code ?? "";

const isNeverSent = (error: unknown) =>
  NEVER_CONNECTED.has(getErrorCode(error));

async function retryIfNeverSent(attempt: () => Promise<Response>) {
  try {
    return await attempt();
  } catch (error) {
    if (!isNeverSent(error)) throw error;
    return attempt();
  }
}

// A call that got no answer, said as what the person can do about it. The real reason is only logged.
function toNoAnswerError(error: unknown, call: string) {
  const name = error instanceof Error ? error.name : String(error);
  logger.warn(`${call} got no answer: ${name} ${getErrorCode(error)}`);
  if (isNeverSent(error))
    return new SandwormError(
      "Sandworm could not be reached. Try again in a moment",
      502
    );
  return new SandwormError(
    "Sandworm didn't answer. It may still have been done, so check before trying again",
    504
  );
}

export type NotebookCell = {
  type: "python" | "markdown";
  title: string;
  content: string;
  // Left out of what a reader is shown: Sandworm's "hidden in published report"
  isHidden?: boolean;
};
export type RunOutput = { type: string; text?: string };
export type RunCell = {
  id: string;
  state: string;
  outputs?: RunOutput[];
  error?: string;
};
type RunReport = { status: "running" | "idle" | "finished"; cells: RunCell[] };

type Options = {
  // The main Sandworm API, with its /api prefix (`SANDWORM_API_URL`)
  baseUrl: string;
  // The person's access token on Sandworm: the work is done as them, in their workspace
  token: string;
  fetch?: typeof fetch;
};

const TIMEOUT_MS = 60_000;
// A run is waited on in turns of this many seconds, as the API answers when a turn ends
const WAIT_SECONDS = 45;

// Sandworm's own API, as one person, for what Stocks needs: make a notebook, put cells in it, run it, read what it printed. These are the
// calls Sandworm's MCP server makes for an agent (apps/mcp/src/tools/notebooks), so the notebooks come out the same.
export function createSandwormClient({
  baseUrl,
  token,
  fetch: send = fetch,
}: Options) {
  const root = baseUrl.replace(/\/$/, "");

  async function reach(path: string, init: RequestInit, timeoutMs: number) {
    // Each try gets its own time limit
    const attemptSend = () =>
      send(`${root}${path}`, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
    try {
      return await retryIfNeverSent(attemptSend);
    } catch (error) {
      throw toNoAnswerError(error, `${init.method} ${path}`);
    }
  }

  async function call<T>(
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = TIMEOUT_MS
  ): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        Cookie: `access_token=${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    };
    const reply = await reach(path, init, timeoutMs);
    if (reply.status === 401)
      throw new SandwormError(
        "Sandworm has signed you out. Connect Sandworm again",
        401
      );
    const json = (await reply.json().catch(() => null)) as T | null;
    if (!reply.ok || json === null)
      throw new SandwormError(
        `Sandworm answered ${reply.status} to ${method} ${path}${describeErrorDetail(json)}`,
        reply.status
      );
    return json;
  }

  // A call as Sandworm answered it, status and body, for a route that passes it on. A person who is signed out is the one answer that is
  // ours to give, since it is their login here that has gone.
  async function forward(
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = TIMEOUT_MS
  ) {
    const hasBody = body !== undefined;
    const init: RequestInit = {
      method,
      headers: {
        Cookie: `access_token=${token}`,
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
      },
      body: hasBody ? JSON.stringify(body) : undefined,
      cache: "no-store",
    };
    const reply = await reach(path, init, timeoutMs);
    if (reply.status === 401)
      throw new SandwormError(
        "Sandworm has signed you out. Connect Sandworm again",
        401
      );
    const text = await reply.text();
    return { status: reply.status, body: parseBody(text) };
  }

  async function runGraphql<T>(
    query: string,
    variables: Record<string, unknown> = {}
  ) {
    const { data, errors } = await call<{
      data?: T;
      errors?: { message: string }[];
    }>("POST", "/graphql", { query, variables });
    if (errors?.length || !data)
      throw new SandwormError(
        errors?.map(({ message }) => message).join("; ") ??
          "Sandworm sent nothing back"
      );
    return data;
  }

  const toDocumentPath = (workspaceId: string, id: string) =>
    `/workspaces/${workspaceId}/documents/${id}`;

  return {
    // Any call Sandworm's API has, as the person: `request("GET", "/workspaces")`. The calls below are made from these two, and a feature that
    // needs one that isn't below uses them directly, so there is one place a call to Sandworm is made.
    request: call,
    graphql: runGraphql,
    forward,

    // The models Sandworm offers a workspace's chat (those that can call tools), as OpenRouter describes them
    async models() {
      const { openRouterModels } = await runGraphql<{
        openRouterModels: { id: string; name: string; details: unknown }[];
      }>("query { openRouterModels { id name details } }");
      return openRouterModels;
    },

    // Their personal workspace, which is where anything done for them from here is done, whichever workspace they last had open in Sandworm
    async workspaceId() {
      try {
        const { getPersonalWorkspace } = await runGraphql<{
          getPersonalWorkspace: { id: string };
        }>("query { getPersonalWorkspace { id } }");
        return getPersonalWorkspace.id;
      } catch (error) {
        // A Sandworm not yet updated has no personal workspace to ask for, and the one they last had open is the nearest to it
        if (
          !(error instanceof SandwormError) ||
          !error.message.includes("getPersonalWorkspace")
        )
          throw error;
        const { getUserWorkspaceInfo } = await runGraphql<{
          getUserWorkspaceInfo: { id: string };
        }>("query { getUserWorkspaceInfo { id } }");
        return getUserWorkspaceInfo.id;
      }
    },

    // A cloud notebook, the kind that can be run from here. With `parentId` it is a sub-notebook of that one.
    async createNotebook(
      workspaceId: string,
      title: string,
      parentId?: string
    ) {
      // Sandworm puts a new top notebook first in its sidebar, and -1 puts a nested one after its siblings
      const place = parentId ? { orderIndex: -1, parentId } : { orderIndex: 0 };
      const { createDocument } = await runGraphql<{
        createDocument: { id: string };
      }>(
        `
          mutation ($workspaceId: String!, $input: CreateDocumentInput!) {
            createDocument(workspaceId: $workspaceId, input: $input) {
              id
            }
          }
        `,
        {
          workspaceId,
          input: { title, version: 2, runtime: "CLOUD", ...place },
        }
      );
      // The editor shows the title from the collaborative document, not the database row
      await call(
        "PUT",
        `${toDocumentPath(workspaceId, createDocument.id)}/title`,
        { title }
      );
      return {
        id: createDocument.id,
        url: `${SANDWORM_WEB_URL()}/workspace/${workspaceId}/documents/${createDocument.id}/notebook/edit`,
      };
    },

    async addCells(
      workspaceId: string,
      notebookId: string,
      cells: NotebookCell[]
    ) {
      const { blocks } = await call<{ blocks: { id: string; kind: string }[] }>(
        "POST",
        `${toDocumentPath(workspaceId, notebookId)}/blocks`,
        {
          blocks: cells.map(({ type, title, content, isHidden }) => ({
            kind: type,
            title,
            source: content,
            ...(isHidden && { hiddenInPublished: true }),
          })),
        }
      );
      return blocks;
    },

    // Runs the given cells and waits for them, turn by turn, until they are done or `turns` run out
    async run(
      workspaceId: string,
      notebookId: string,
      cellIds: string[],
      turns = 4
    ) {
      const path = `${toDocumentPath(workspaceId, notebookId)}/run`;
      let report = await call<RunReport>(
        "POST",
        path,
        { blockIds: cellIds, waitSeconds: WAIT_SECONDS },
        (WAIT_SECONDS + 15) * 1000
      );
      for (let turn = 1; report.status === "running" && turn < turns; turn++)
        report = await call<RunReport>(
          "GET",
          `${path}?waitSeconds=${WAIT_SECONDS}`,
          undefined,
          (WAIT_SECONDS + 15) * 1000
        );
      if (report.status === "running")
        throw new SandwormError("The notebook is taking too long to run");
      return report.cells;
    },
  };
}

// What GraphQL said was wrong with a call it refused (a field it doesn't have, say), to tell it apart from any other refusal
const describeErrorDetail = (json: unknown) => {
  const message = (json as { errors?: { message?: string }[] } | null)
    ?.errors?.[0]?.message;
  return message ? `: ${message}` : "";
};

// What Sandworm sent as JSON, or as the text it was when it isn't
function parseBody(text: string): unknown {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 2000) };
  }
}

export type SandwormClient = ReturnType<typeof createSandwormClient>;
