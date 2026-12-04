import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Markdown } from "@/components/Agent/blocks/Markdown";
import { OpenResearchContext } from "@/components/Workspace/OpenResearchContext";

const DOCUMENT = "9812e54f-d0b5-4bac-9ac1-fe2024c55a92";
const URL = `https://app.sandwormlab.xyz/workspace/f46b389a-501b-49ee-8f5f-bd5faeef7e2f/documents/${DOCUMENT}/notebook/edit`;

const drawn = (documentId: string, open = vi.fn()) =>
  render(
    <OpenResearchContext value={{ open, documentId }}>
      <Markdown text={`The findings are here: ${URL}`} />
    </OpenResearchContext>
  );

describe("a link to a notebook in the chat", () => {
  it("opens the Studio when that is the notebook it is drawing", () => {
    const open = vi.fn();
    drawn(DOCUMENT, open);

    fireEvent.click(screen.getByRole("button", { name: "Studio / Research" }));

    expect(open).toHaveBeenCalled();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("leads out to Sandworm for any other notebook", () => {
    drawn("00000000-0000-0000-0000-000000000000");

    expect(screen.getByRole("link")).toHaveAttribute("href", URL);
  });
});
