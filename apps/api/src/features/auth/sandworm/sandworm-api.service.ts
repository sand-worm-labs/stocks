import { Injectable } from "@nestjs/common";

import { settings } from "@/config/settings";
import {
  createSandwormClient,
  SandwormError,
  type SandwormClient,
} from "@/infrastructure/sandworm/sandworm.client";

import { SandwormSession } from "./sandworm-session.service";

// All of Sandworm's API, as the person who is asking. A feature that needs something from Sandworm asks here for a client and calls it
// (`client.request("GET", "/workspaces")` or `client.graphql(...)`), so how a person is signed in there, and renewed, is in one place.
@Injectable()
export class SandwormApi {
  constructor(private readonly session: SandwormSession) {}

  /// The client for this person. Their login is renewed if it has run out; if Sandworm no longer takes it, they have to connect Sandworm
  /// again, which is said as a 401.
  async as(userId: string): Promise<SandwormClient> {
    const baseUrl = settings().sandworm.apiUrl;
    if (!baseUrl)
      throw new SandwormError(
        "Sandworm is not set up here (SANDWORM_API_URL)",
        503
      );

    const token = await this.session.tokenOf(userId);
    if (!token)
      throw new SandwormError(
        "Sandworm has signed you out. Connect Sandworm again",
        401
      );

    return createSandwormClient({ baseUrl, token });
  }

  /// What the Stocks MCP server needs to open Sandworm's own MCP server as this person: where it is, and their login there, renewed if it has
  /// run out. Handed only to the MCP server, which is ours, and never put in a tool's answer.
  async getMcpAccess(userId: string) {
    const url = settings().sandworm.mcpUrl;
    if (!url)
      throw new SandwormError(
        "Sandworm's tools aren't set up here (SANDWORM_MCP_URL)",
        503
      );

    const token = await this.session.tokenOf(userId);
    if (!token)
      throw new SandwormError(
        "Sandworm has signed you out. Connect Sandworm again",
        401
      );

    return { url, token };
  }
}
