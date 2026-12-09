import { beforeEach, describe, expect, it, vi } from "vitest";

import { findPublicNotebookUrl } from "@/lib/notebook/public";

const call = vi.fn();
vi.mock("@/lib/strategies/client", () => ({
  call: (...args: unknown[]) => call(...args),
}));

const WORKSPACE = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = "22222222-2222-4222-8222-222222222222";

describe("findPublicNotebookUrl", () => {
  beforeEach(() => call.mockReset());

  it("asks for the notebook to be shared by link, and gives the link it is shared at", async () => {
    call.mockResolvedValue({ url: "https://app.sandworm.test/notebooks/abc" });

    const url = await findPublicNotebookUrl(
      `https://app.sandworm.test/workspace/${WORKSPACE}/documents/${DOCUMENT}/notebook/edit`
    );

    expect(url).toBe("https://app.sandworm.test/notebooks/abc");
    expect(call).toHaveBeenCalledWith(
      `/api/sandworm/notebooks/${WORKSPACE}/${DOCUMENT}/public`,
      "POST"
    );
  });

  it("leaves a link that is no notebook's as it is", async () => {
    expect(await findPublicNotebookUrl("https://example.com/page")).toBe(
      "https://example.com/page"
    );
    expect(call).not.toHaveBeenCalled();
  });
});
