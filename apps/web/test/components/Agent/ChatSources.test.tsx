import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChatSources } from "@/components/Agent/ChatSources";

const finding = (site: string, text = `from ${site}`) => ({
  text,
  url: `https://www.${site}/page`,
});

describe("the sources card in the chat", () => {
  it("counts each page once and names the first three sites", () => {
    render(
      <ChatSources
        findings={[
          finding("a.com"),
          finding("a.com", "more from a.com"),
          finding("b.com"),
          finding("c.com"),
          finding("d.com"),
        ]}
      />
    );

    const card = screen.getByRole("button", { name: /Outside sources \(4\)/ });
    expect(card).toHaveTextContent("a.com, b.com, c.com, +1");
  });

  it("opens to what each page said, with its link", () => {
    render(<ChatSources findings={[finding("a.com", "Orders rose.")]} />);
    expect(screen.queryByRole("link")).toBeNull();

    fireEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("link", { name: "a.com" })).toHaveAttribute(
      "href",
      "https://www.a.com/page"
    );
  });

  it("is not there while nothing has been read", () => {
    const { container } = render(<ChatSources findings={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
