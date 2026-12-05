import type { IncomingMessage, ServerResponse } from "node:http";

import type { Config } from "../config";
import { MESSAGES } from "../constants";
import { describeError, logger } from "../lib/log";
import { send } from "./request";
import { handleBasket } from "./routes/basket";
import { handleChat } from "./routes/chat";
import { handleDesign } from "./routes/design";
import { handleTool } from "./routes/tool";

const log = logger("http");

type Route = (
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) => Promise<void>;

// Every route this app answers, each a POST. A new one is a file in routes/ and a line here.
const ROUTES: Record<string, Route> = {
  "/basket": handleBasket,
  "/chat": handleChat,
  "/design": handleDesign,
  "/tool": handleTool,
};

export function createHandler(config: Config) {
  return (request: IncomingMessage, response: ServerResponse) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname === "/health") return send(response, 200, { ok: true });

    const route = ROUTES[pathname];
    if (!route) return send(response, 404, { error: MESSAGES.notFound });
    if (request.method !== "POST") {
      return send(response, 405, { error: MESSAGES.usePost });
    }

    route(request, response, config).catch((error: unknown) => {
      log.error("Unhandled", describeError(error));
      if (!response.headersSent) {
        send(response, 500, { error: MESSAGES.wentWrong });
        return;
      }
      response.end();
    });
  };
}
