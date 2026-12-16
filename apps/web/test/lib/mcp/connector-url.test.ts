import { afterEach, describe, expect, it, vi } from "vitest";

import { getConnectorUrl } from "@/lib/mcp/connector-url";

afterEach(() => vi.unstubAllEnvs());

describe("the address agents connect to", () => {
  it("is mcp. in front of the site's own domain", () => {
    vi.stubEnv("MCP_PUBLIC_URL", "");
    vi.stubEnv("APP_URL", "https://stocks.sandwormlab.xyz");
    expect(getConnectorUrl()).toBe("https://mcp.stocks.sandwormlab.xyz/mcp");
  });

  it("is the one set, when it is set", () => {
    vi.stubEnv("MCP_PUBLIC_URL", "https://agents.example.com/mcp");
    expect(getConnectorUrl()).toBe("https://agents.example.com/mcp");
  });
});
