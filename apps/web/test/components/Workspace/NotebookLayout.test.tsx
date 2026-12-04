import { act, fireEvent, render, screen } from "@testing-library/react";
import { PiListChecks } from "react-icons/pi";
import { describe, expect, it, vi } from "vitest";

import { NotebookLayout } from "@/components/Workspace/NotebookLayout";
import { SourcesPanel } from "@/components/Workspace/SourcesPanel";
import { StudioTabs } from "@/components/Workspace/StudioTabs";
import { askAgent } from "@/lib/agent/ask";

vi.mock("@/lib/agent/client", () => ({
  loadThread: vi.fn().mockResolvedValue({ messages: [] }),
}));

const selected = () => screen.getByRole("tab", { selected: true }).textContent;

describe("the workspace", () => {
  it("goes to the chat when something on the page asks the agent", () => {
    render(<NotebookLayout chat={<p>Chat</p>} studio={<p>Studio</p>} />);
    expect(selected()).toBe("Studio");

    act(() => void askAgent("What could go wrong?"));

    expect(selected()).toBe("Chat");
  });

  it("has no sources tab when there is nothing for it to hold", () => {
    render(<NotebookLayout chat={null} studio={null} />);

    expect(screen.queryByRole("tab", { name: "Sources" })).toBeNull();
  });
});

describe("the studio's tiles", () => {
  const section = (id: string) => ({
    id,
    label: id,
    icon: PiListChecks,
    tint: "",
    content: <p>content of {id}</p>,
  });

  it("draws a section only once it is opened, and keeps it after", () => {
    const sections = [section("rules"), section("report")];
    const onChange = vi.fn();
    const { rerender } = render(
      <StudioTabs sections={sections} current="rules" onChange={onChange} />
    );
    expect(screen.queryByText("content of report")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Back to the studio" }));
    expect(onChange).toHaveBeenCalledWith(null);
    rerender(
      <StudioTabs sections={sections} current={null} onChange={onChange} />
    );
    fireEvent.click(screen.getByRole("button", { name: "report" }));
    expect(onChange).toHaveBeenCalledWith("report");
    rerender(
      <StudioTabs sections={sections} current="report" onChange={onChange} />
    );

    expect(screen.getByText("content of report")).toBeVisible();
    expect(screen.getByText("content of rules")).not.toBeVisible();
  });

  it("lists what has been made, and opens it", () => {
    const onChange = vi.fn();
    const research = {
      ...section("research"),
      made: { title: "Research notebook", detail: "2 sources" },
    };
    render(
      <StudioTabs sections={[research]} current={null} onChange={onChange} />
    );

    fireEvent.click(screen.getByRole("button", { name: /Research notebook/ }));

    expect(onChange).toHaveBeenCalledWith("research");
  });
});

describe("shutting a side of the workspace", () => {
  it.each(["sources", "studio"])("hides the %s and brings it back", name => {
    render(<NotebookLayout sources={<p>S</p>} chat={null} studio={null} />);

    fireEvent.click(screen.getByRole("button", { name: `Hide ${name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Show ${name}` }));

    expect(
      screen.getByRole("button", { name: `Hide ${name}` })
    ).toBeInTheDocument();
  });
});

describe("searching from the sources", () => {
  it("asks the agent for it, to be cited and kept", () => {
    const heard = vi.fn();
    window.addEventListener("stocks:ask-agent", event =>
      heard((event as CustomEvent<string>).detail)
    );
    render(<SourcesPanel strategyId="s1" />);

    fireEvent.change(
      screen.getByRole("textbox", { name: "Search the web for new sources" }),
      { target: { value: "robot order books" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(heard).toHaveBeenCalledWith(
      expect.stringContaining("robot order books")
    );
  });
});
