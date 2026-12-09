import { act, fireEvent, render, screen } from "@testing-library/react";
import { PiListChecks } from "react-icons/pi";
import { describe, expect, it, vi } from "vitest";

import {
  NotebookLayout,
  SHOW_STUDIO_EVENT,
} from "@/components/Workspace/NotebookLayout";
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

  it("goes to the studio when something outside it opens a section", () => {
    render(<NotebookLayout chat={<p>Chat</p>} studio={<p>Studio</p>} />);
    fireEvent.click(screen.getByRole("tab", { name: "Chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide studio" }));

    act(() => void window.dispatchEvent(new Event(SHOW_STUDIO_EVENT)));

    expect(selected()).toBe("Studio");
    screen.getByRole("button", { name: "Hide studio" });
  });

  it("shuts one side when the other opens, in a window too narrow for both", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      query =>
        ({
          matches: true,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList // only what the hook reads
    );
    render(
      <NotebookLayout
        sources={<p>Sources</p>}
        chat={<p>Chat</p>}
        studio={<p>Studio</p>}
      />
    );
    screen.getByRole("button", { name: "Hide studio" });

    fireEvent.click(screen.getByRole("button", { name: "Show sources" }));

    screen.getByRole("button", { name: "Hide sources" });
    screen.getByRole("button", { name: "Show studio" });

    fireEvent.click(screen.getByRole("button", { name: "Show studio" }));

    screen.getByRole("button", { name: "Show sources" });
    vi.restoreAllMocks();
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
    const studio = (current: string | null) => (
      <NotebookLayout
        chat={null}
        studio={
          <StudioTabs
            sections={sections}
            current={current}
            onChange={onChange}
          />
        }
      />
    );
    const { rerender } = render(studio("rules"));
    expect(screen.queryByText("content of report")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Back to the studio" }));
    expect(onChange).toHaveBeenCalledWith(null);
    rerender(studio(null));
    fireEvent.click(screen.getByRole("button", { name: "report" }));
    expect(onChange).toHaveBeenCalledWith("report");
    rerender(studio("report"));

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
  it("starts with the sources shut, so the conversation and the studio aren't crowded by a third panel", () => {
    render(<NotebookLayout sources={<p>S</p>} chat={null} studio={null} />);

    screen.getByRole("button", { name: "Show sources" });
    screen.getByRole("button", { name: "Hide studio" });
  });

  it.each(["sources", "studio"])("hides the %s and brings it back", name => {
    render(<NotebookLayout sources={<p>S</p>} chat={null} studio={null} />);
    // The sources start shut, so they are opened first
    if (name === "sources")
      fireEvent.click(screen.getByRole("button", { name: "Show sources" }));

    fireEvent.click(screen.getByRole("button", { name: `Hide ${name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Show ${name}` }));

    expect(
      screen.getByRole("button", { name: `Hide ${name}` })
    ).toBeInTheDocument();
  });

  it("keeps the studio shut while it waits for the report, and opens it once the report is made", () => {
    const layout = (isStudioWaiting: boolean) => (
      <NotebookLayout
        chat={null}
        studio={null}
        isStudioWaiting={isStudioWaiting}
      />
    );
    const { rerender } = render(layout(true));
    screen.getByRole("button", { name: "Show studio" });

    rerender(layout(false));

    screen.getByRole("button", { name: "Hide studio" });
  });

  it("lets the person open a waiting studio themselves, and doesn't shut it again when the report comes", () => {
    const layout = (isStudioWaiting: boolean) => (
      <NotebookLayout
        chat={null}
        studio={null}
        isStudioWaiting={isStudioWaiting}
      />
    );
    const { rerender } = render(layout(true));
    fireEvent.click(screen.getByRole("button", { name: "Show studio" }));

    rerender(layout(false));

    screen.getByRole("button", { name: "Hide studio" });
  });

  it("starts with the studio open when it has nothing to wait for", () => {
    render(
      <NotebookLayout chat={null} studio={null} isStudioWaiting={false} />
    );

    screen.getByRole("button", { name: "Hide studio" });
  });
});

describe("a shut side's icons", () => {
  it("opens the studio on the section picked", () => {
    const onChange = vi.fn();
    const report = {
      id: "report",
      label: "Report",
      icon: PiListChecks,
      tint: "",
      content: null,
    };
    render(
      <NotebookLayout
        chat={null}
        studio={
          <StudioTabs sections={[report]} current={null} onChange={onChange} />
        }
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Hide studio" }));

    fireEvent.click(screen.getByRole("button", { name: "Open Report" }));

    expect(onChange).toHaveBeenCalledWith("report");
    screen.getByRole("button", { name: "Hide studio" });
  });

  it("shows the stocks of shut sources, and opens them", () => {
    render(
      <NotebookLayout
        sources={<SourcesPanel stocks={["SNDKc"]} />}
        chat={null}
        studio={null}
      />
    );
    // They start shut: their icons are already in the strip

    fireEvent.click(screen.getByRole("button", { name: "Open SNDKc" }));

    screen.getByRole("button", { name: "Hide sources" });
  });
});

describe("resizing the workspace", () => {
  const columns = () => {
    const grid = screen.getByRole("region", { name: "Chat" }).parentElement!;
    return grid.style.getPropertyValue("--columns");
  };

  it("keeps the width a side is moved to, until it is reset", () => {
    render(<NotebookLayout chat={null} studio={null} />);
    const handle = screen.getByRole("separator", { name: "Resize studio" });

    fireEvent.keyDown(handle, { key: "ArrowLeft" });

    expect(columns()).toContain("minmax(14rem,224px)");
    expect(localStorage.getItem("stocks:studio-width")).toBe("224");

    fireEvent.doubleClick(handle);

    expect(columns()).not.toContain("224px");
    expect(localStorage.getItem("stocks:studio-width")).toBeNull();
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
