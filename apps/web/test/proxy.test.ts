// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "@/proxy";

const visit = (path: string) =>
  proxy(new NextRequest(`http://localhost${path}`));

describe("what someone who isn't signed in can open", () => {
  it.each([
    "/",
    "/markets",
    "/markets/NVDAx",
    "/strategies",
    "/strategies/new/brief",
    "/portfolio",
    "/activity",
    "/settings",
    "/share/some-token",
  ])("lets them look at %s", async path => {
    const page = await visit(path);
    expect(page.headers.get("location")).toBeNull();
  });

  it.each(["/strategies/trash", "/strategies/abc", "/onboarding"])(
    "asks them to sign in for %s",
    async path => {
      const page = await visit(path);
      expect(page.status).toBe(307);
      expect(page.headers.get("location")).toContain("/signin?next=");
    }
  );
});
