import { beforeEach, describe, expect, it, vi } from "vitest";

import { getSignedInUserId } from "@/lib/auth/session";
import { getSession } from "@/lib/session/source";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/auth/session", () => ({ getSignedInUserId: vi.fn() }));
vi.mock("@/lib/onboarding/profile", () => ({
  readOnboarding: async () => ({
    profile: { name: "Ada", interests: [] },
    done: true,
    welcomePending: false,
  }),
}));
// React's cache is for a server render; here each call reads afresh
vi.mock("react", async importReact => ({
  ...(await importReact<typeof import("react")>()),
  cache: (read: unknown) => read,
}));

const signedInAs = vi.mocked(getSignedInUserId);

describe("the name a page greets with", () => {
  beforeEach(() => vi.resetAllMocks());

  it("is the person's own when they are signed in", async () => {
    signedInAs.mockResolvedValue("user-1");

    const { user } = await getSession();

    expect(user.firstName).toBe("Ada");
  });

  it("is nobody's when they are not, though the browser still remembers it", async () => {
    signedInAs.mockResolvedValue(undefined);

    const { user } = await getSession();

    expect(user.firstName).toBeUndefined();
  });
});
