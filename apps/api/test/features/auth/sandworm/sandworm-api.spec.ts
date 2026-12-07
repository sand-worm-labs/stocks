import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import type { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";

jest.mock("@/config/settings", () => ({
  settings: () => ({
    sandworm: {
      apiUrl: process.env.TEST_SANDWORM_API_URL,
      mcpUrl: process.env.TEST_SANDWORM_MCP_URL,
    },
  }),
}));

const sessionWith = (token: string | undefined) =>
  ({
    getToken: jest.fn().mockResolvedValue(token),
  }) as unknown as SandwormSession;

describe("Sandworm's API as the person asking", () => {
  afterEach(() => {
    delete process.env.TEST_SANDWORM_API_URL;
    delete process.env.TEST_SANDWORM_MCP_URL;
  });

  it("gives a client once they have connected Sandworm", async () => {
    process.env.TEST_SANDWORM_API_URL = "https://api.example.com/api";
    const client = await new SandwormApi(sessionWith("live")).as("user-1");
    expect(typeof client.request).toBe("function");
    expect(typeof client.graphql).toBe("function");
  });

  it("says to connect Sandworm again when they have not, as a 401", async () => {
    process.env.TEST_SANDWORM_API_URL = "https://api.example.com/api";
    await expect(
      new SandwormApi(sessionWith(undefined)).as("user-1")
    ).rejects.toMatchObject({ status: 401 });
  });

  it("says so when there is no Sandworm to ask", async () => {
    await expect(
      new SandwormApi(sessionWith("live")).as("user-1")
    ).rejects.toMatchObject({ status: 503 });
  });

  describe("the way into Sandworm's MCP server", () => {
    it("is where it is and their login there, for the Stocks MCP server to open it as them", async () => {
      process.env.TEST_SANDWORM_MCP_URL = "https://mcp.example.com/mcp";
      expect(
        await new SandwormApi(sessionWith("live")).getMcpAccess("user-1")
      ).toEqual({ url: "https://mcp.example.com/mcp", token: "live" });
    });

    it("says to connect Sandworm when they have not, as a 401", async () => {
      process.env.TEST_SANDWORM_MCP_URL = "https://mcp.example.com/mcp";
      await expect(
        new SandwormApi(sessionWith(undefined)).getMcpAccess("user-1")
      ).rejects.toMatchObject({ status: 401 });
    });

    it("says so when Sandworm's MCP server isn't set up here, without looking for their login", async () => {
      const session = sessionWith("live");
      await expect(
        new SandwormApi(session).getMcpAccess("user-1")
      ).rejects.toMatchObject({ status: 503 });
      expect(session.getToken).not.toHaveBeenCalled();
    });
  });
});
