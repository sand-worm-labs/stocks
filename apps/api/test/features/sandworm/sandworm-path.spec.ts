import { toSandwormPath } from "@/features/sandworm/sandworm-path";

describe("the path a call to Sandworm stands for", () => {
  it("is the path after /sandworm/api, with its query", () => {
    expect(toSandwormPath("/sandworm/api/workspaces")).toBe("/workspaces");
    expect(
      toSandwormPath(
        "/sandworm/api/workspaces/ws-1/documents/d?waitSeconds=45&x=1"
      )
    ).toBe("/workspaces/ws-1/documents/d?waitSeconds=45&x=1");
  });

  it.each([
    ["a way out with ..", "/sandworm/api/../health"],
    ["an encoded ..", "/sandworm/api/%2e%2e/health"],
    ["an encoded slash", "/sandworm/api/workspaces%2F..%2Fadmin"],
    ["an encoded backslash", "/sandworm/api/a%5Cb"],
    ["an empty segment", "/sandworm/api/workspaces//x"],
    ["nothing after the prefix", "/sandworm/api/"],
    ["a different route", "/sandworm/graphql"],
  ])("is refused for %s", (_, url) => {
    expect(toSandwormPath(url)).toBeUndefined();
  });
});
