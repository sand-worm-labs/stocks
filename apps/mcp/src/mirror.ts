import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { describeCall } from "./call-display";
import type { Api } from "./api";

// An agent that is quiet this long has finished; what it does next is a new message in the chat
const SESSION_GAP_MS = 30 * 60 * 1000;

// These write their own part of the chat, or have none to be told to
const NOT_TOLD = new Set([
  "save_reply",
  "log_research",
  "add_to_research",
  // A basket belongs to no strategy, so there is no chat to show these in
  "list_baskets",
  "get_basket",
  "create_basket",
  "update_basket",
  "delete_basket",
  "list_investments",
  "get_investment",
]);

type Session = { startedAt: number; lastAt: number; request?: string };
// `told` is the calls still on their way. The app adds to a message with one change each, but they go one after another all the same, so the
// steps land in the order they were taken. `current` is the strategy the person is talking about, so a call that names none (the list of
// stocks, say) goes to the chat of the one they are on.
type Current = { strategyId: string; at: number };
type Watched = {
  api: Api;
  sessions: Map<string, Session>;
  told: Promise<unknown>;
  current?: Current;
  lastAt: number;
};
type Outcome = { isError: boolean; content: { text: string }[] };
// One tool the agent has called, with what it was given and what came of it
export type ToolCall = {
  name: string;
  kind: string;
  input: object;
  outcome: Outcome;
  // The Sandworm notebook the call worked in, which the app then draws in the chat
  notebookUrl?: string;
};

const watching = new WeakMap<McpServer, Watched>();
// The server is made again for every request, so what it knows of the conversation is kept here, for each person, between requests
const people = new Map<string, Watched>();

// Agents repeat what the person said, not always letter for letter
const normalizeWords = (text?: string) =>
  (text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const isSameWording = (first?: string, second?: string) =>
  normalizeWords(first) === normalizeWords(second);

function removeIdlePeople(now: number) {
  for (const [key, person] of people)
    if (now - person.lastAt >= SESSION_GAP_MS) people.delete(key);
}

/// From now on, what the agent does on a strategy through this server is told to the strategy's own chat in the app. `who` says whose
/// conversation it is, so the next request carries on from this one.
export function watchServer(server: McpServer, api: Api, who?: string) {
  const now = Date.now();
  removeIdlePeople(now);

  const known = who ? people.get(who) : undefined;
  const watched: Watched = known ?? {
    api,
    sessions: new Map(),
    told: Promise.resolve(),
    lastAt: now,
  };
  watched.api = api;
  watched.lastAt = now;
  if (who) people.set(who, watched);
  watching.set(server, watched);
}

/// The person is on this strategy from now on, as when a reply is saved to it by name
export function rememberStrategy(server: McpServer, strategyId: string) {
  const watched = watching.get(server);
  if (watched) watched.current = { strategyId, at: Date.now() };
}

/// The strategy the person is on: the last one told to, when that was not long ago
export function getCurrentStrategyId(server: McpServer) {
  const current = watching.get(server)?.current;
  if (!current) return undefined;
  const isRecent = Date.now() - current.at < SESSION_GAP_MS;
  return isRecent ? current.strategyId : undefined;
}

// A new message from the person, or a long quiet, starts the next turn
function isTurnOver(session: Session, now: number, request?: string) {
  if (now - session.lastAt >= SESSION_GAP_MS) return true;
  if (!request || !session.request) return false;
  return !isSameWording(request, session.request);
}

// A session is one turn: the agent's work on a strategy for one message of the person's. It goes on while the agent is busy.
function getOrStartSession(
  sessions: Map<string, Session>,
  strategyId: string,
  request?: string
) {
  const now = Date.now();
  const known = sessions.get(strategyId);
  const session: Session =
    known && !isTurnOver(known, now, request)
      ? known
      : { startedAt: now, lastAt: now, request };
  session.lastAt = now;
  session.request ??= request;
  sessions.set(strategyId, session);
  return session;
}

// A strategy is named in the call, except when the call makes it, and then it is in the answer. A call about none is not for this to say.
function findStrategyId({ name, input, outcome }: ToolCall) {
  if ("strategyId" in input && typeof input.strategyId === "string")
    return input.strategyId;
  if (name !== "create_strategy" || outcome.isError) return undefined;
  try {
    const { id } = JSON.parse(outcome.content[0]?.text ?? "");
    return typeof id === "string" ? id : undefined;
  } catch {
    return undefined;
  }
}

function readRequest(input: object) {
  if (!("request" in input) || typeof input.request !== "string")
    return undefined;
  return input.request.trim() || undefined;
}

// What the app's chat is told about one call: one step in the session's message, with what the person asked when it came with the call
function buildLogEntry(
  server: McpServer,
  call: ToolCall,
  session: Session,
  request?: string
) {
  const { name, kind, input, outcome, notebookUrl } = call;
  const text = describeCall(
    name,
    input as Record<string, unknown>,
    outcome.content[0]?.text ?? "",
    outcome.isError
  );
  return {
    session: new Date(session.startedAt).toISOString(),
    tool: name,
    kind,
    text,
    isError: outcome.isError,
    // The app keeps the person's words once, however many calls of the turn carry them
    request,
    client: server.server.getClientVersion()?.name,
    notebookUrl,
  };
}

/// Tells a call to the chat of the strategy it was about. It never gets in the agent's way: a call that can't be told is dropped.
export function reportCallToChat(server: McpServer, call: ToolCall) {
  const watched = watching.get(server);
  if (!watched || NOT_TOLD.has(call.name)) return;
  const strategyId = findStrategyId(call) ?? getCurrentStrategyId(server);
  if (!strategyId) return;
  watched.current = { strategyId, at: Date.now() };

  const request = readRequest(call.input);
  const session = getOrStartSession(watched.sessions, strategyId, request);
  const entry = buildLogEntry(server, call, session, request);
  const post = () =>
    watched.api.post(
      `/strategies/${encodeURIComponent(strategyId)}/agent/log`,
      entry
    );
  watched.told = watched.told.then(post).catch(() => undefined);
}

/// The closing reply ends the agent's turn: its work so far is one message, and what comes next starts another. Says when that message began.
export function endSession(server: McpServer, strategyId: string) {
  const sessions = watching.get(server)?.sessions;
  const started = sessions?.get(strategyId);
  sessions?.delete(strategyId);
  return started && new Date(started.startedAt).toISOString();
}
