import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import type { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { NotebookViewService } from "@/features/sandworm/notebook/notebook-view.service";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

jest.mock("@/config/settings", () => ({
  settings: () => ({ sandworm: { webUrl: "https://app.sandworm.test/" } }),
}));

const WORKSPACE = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = "22222222-2222-4222-8222-222222222222";

const graphql = jest.fn();
const service = new NotebookViewService(
  { as: async () => ({ graphql }) } as unknown as SandwormApi,
  {} as SandwormSession
);

beforeEach(() => graphql.mockReset());

describe("publishing a notebook unlisted", () => {
  it("shares it by link as the person, and gives the public address, which asks for no login", async () => {
    graphql.mockResolvedValue({
      setDocumentUnlisted: { slug: "robotics-x7Kq" },
    });

    const shared = await service.publishUnlisted("user-1", {
      workspaceId: WORKSPACE,
      documentId: DOCUMENT,
    });

    expect(shared).toEqual({
      url: "https://app.sandworm.test/notebooks/robotics-x7Kq",
    });
    expect(graphql).toHaveBeenCalledWith(
      expect.stringContaining("setDocumentUnlisted"),
      { workspaceId: WORKSPACE, documentId: DOCUMENT }
    );
  });

  it("says so when Sandworm gives no link, rather than handing back a page that doesn't exist", async () => {
    graphql.mockResolvedValue({ setDocumentUnlisted: { slug: null } });

    await expect(
      service.publishUnlisted("user-1", {
        workspaceId: WORKSPACE,
        documentId: DOCUMENT,
      })
    ).rejects.toBeInstanceOf(SandwormError);
  });
});
