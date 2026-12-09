import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageTabs } from "@/components/Flow/PageTabs";
import { askAgent } from "@/lib/agent/ask";

const panel = (name: string) => screen.getByRole("tabpanel", { name });
const showTab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));

const renderPage = (links?: React.ReactNode) =>
  render(
    <PageTabs
      title={<h1>Hardware and Memory</h1>}
      links={links}
      sources={<p>The sources</p>}
      chat={<input aria-label="Message" />}
    >
      <p>The overview</p>
    </PageTabs>
  );

describe("a strategy's tabs", () => {
  it("opens on the page, with its header above the tabs", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { name: "Hardware and Memory" })
    ).toBeVisible();
    expect(panel("Overview")).toBeVisible();
    expect(screen.queryByRole("tabpanel", { name: "Chat" })).toBeNull();
  });

  it("shows the sources and the chat each in a tab of its own", () => {
    renderPage();

    showTab("Sources");
    expect(screen.getByText("The sources")).toBeVisible();
    expect(screen.getByText("The overview")).not.toBeVisible();

    showTab("Chat");
    expect(panel("Chat")).toBeVisible();
    expect(screen.getByText("The sources")).not.toBeVisible();
  });

  it("keeps the chat as it was left when the person comes back to it", () => {
    renderPage();
    showTab("Chat");
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
      target: { value: "How did it do?" },
    });

    showTab("Overview");
    showTab("Chat");

    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
      "How did it do?"
    );
  });

  it("goes to the chat when something on the page asks the agent", () => {
    renderPage();

    act(() => void askAgent("What could go wrong?"));

    expect(panel("Chat")).toBeVisible();
  });

  it("gives what the studio held while it was made a tab each: research and backtest", () => {
    render(
      <PageTabs
        research={<p>The research notebook</p>}
        backtest={<p>The backtest</p>}
        chat={null}
      >
        <p>The overview</p>
      </PageTabs>
    );

    showTab("Research");
    expect(screen.getByText("The research notebook")).toBeVisible();
    showTab("Backtest");
    expect(screen.getByText("The backtest")).toBeVisible();
    expect(screen.getByText("The research notebook")).not.toBeVisible();
  });

  it("has no sources tab when there is nothing for it to hold", () => {
    render(
      <PageTabs chat={null}>
        <p>The overview</p>
      </PageTabs>
    );

    expect(screen.queryByRole("tab", { name: "Sources" })).toBeNull();
  });

  // The page's own tabs are links to its other pages; one of them stands for the page in place of an Overview button
  it("puts the page's links first, and a click on one shows the page again", () => {
    renderPage(
      <nav aria-label="Strategy pages">
        <a href="#rules">Rules</a>
      </nav>
    );
    expect(screen.queryByRole("tab", { name: "Overview" })).toBeNull();
    showTab("Chat");

    fireEvent.click(screen.getByRole("link", { name: "Rules" }));

    expect(panel("Overview")).toBeVisible();
    expect(screen.getByRole("tab", { name: "Chat" })).toHaveAttribute(
      "aria-selected",
      "false"
    );
  });
});
