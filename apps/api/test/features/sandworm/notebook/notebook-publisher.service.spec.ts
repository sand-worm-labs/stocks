import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import type { PublishedLinks } from "@/features/sandworm/notebook/published-links.service";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

jest.mock("@/config/settings", () => ({
  settings: () => ({ sandworm: { webUrl: "https://app.sandworm.test/" } }),
}));

const WORKSPACE = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = "22222222-2222-4222-8222-222222222222";
const NOTEBOOK = { workspaceId: WORKSPACE, documentId: DOCUMENT };
const SHARED = "https://app.sandworm.test/notebooks/robotics-x7Kq";

const graphql = jest.fn();
// The kept links, held in memory in place of the database
const kept = new Map<string, string>();
const links = {
  keep: async (userId: string, documentId: string, url: string) =>
    void kept.set(`${userId}:${documentId}`, url),
  find: async (userId: string, documentId: string) =>
    kept.get(`${userId}:${documentId}`),
} as unknown as PublishedLinks;
const publisher = new NotebookPublisher(
  { as: async () => ({ graphql }) } as unknown as SandwormApi,
  links
);

beforeEach(() => {
  kept.clear();
  graphql
    .mockReset()
    .mockResolvedValue({ setDocumentUnlisted: { slug: "robotics-x7Kq" } });
});

describe("publishing a notebook unlisted", () => {
  it("shares it by link as the person, and gives the address, which asks for no login", async () => {
    expect(await publisher.publish("user-1", NOTEBOOK)).toBe(SHARED);
    expect(graphql).toHaveBeenCalledWith(
      expect.stringContaining("setDocumentUnlisted"),
      NOTEBOOK
    );
  });

  it("says so when Sandworm gives no link, rather than handing back a page that doesn't exist", async () => {
    graphql.mockResolvedValue({ setDocumentUnlisted: { slug: null } });

    await expect(publisher.publish("user-1", NOTEBOOK)).rejects.toBeInstanceOf(
      SandwormError
    );
  });

  it("publishes once for all who ask while it waits its turn, and again for a change made after it started", async () => {
    const together = [1, 2, 3].map(() => publisher.publish("user-1", NOTEBOOK));
    await Promise.all(together);
    expect(graphql).toHaveBeenCalledTimes(1);

    await publisher.publish("user-1", NOTEBOOK);
    expect(graphql).toHaveBeenCalledTimes(2);
  });

  it("only logs what goes wrong when nobody asked by hand", async () => {
    graphql.mockRejectedValue(new SandwormError("No access"));
    const url = `https://app.sandworm.test/workspace/${WORKSPACE}/documents/${DOCUMENT}`;

    expect(await publisher.publishQuietly("user-1", url)).toBeUndefined();
    expect(
      await publisher.publishQuietly("user-1", "https://example.com")
    ).toBeUndefined();
    expect(graphql).toHaveBeenCalledTimes(1);
  });

  it("still gives the link it was published at once the person's Sandworm login has run out", async () => {
    await publisher.publish("user-1", NOTEBOOK);
    graphql.mockRejectedValue(new SandwormError("Connect Sandworm again", 401));

    expect(await publisher.findLink("user-1", NOTEBOOK)).toBe(SHARED);
    await expect(publisher.findLink("user-2", NOTEBOOK)).rejects.toBeInstanceOf(
      SandwormError
    );
  });
});
