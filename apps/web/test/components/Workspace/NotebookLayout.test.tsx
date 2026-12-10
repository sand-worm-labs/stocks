import { act, fireEvent, render, screen } from "@testing-library/react";
import { PiListChecks } from "react-icons/pi";
import { describe, expect, it, vi } from "vitest";

import {
  NotebookLayout,
  SHOW_STUDIO_EVENT,
} from "@/components/Workspace/NotebookLayout";
import { StrategyListProvider } from "@/components/Workspace/StrategyListContext";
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
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: true,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList // only what the hook reads
    );
    render(<NotebookLayout chat={<p>Chat</p>} studio={<p>Studio</p>} />);
    screen.getByRole("button", { name: "Hide studio" });

    fireEvent.click(screen.getByRole("button", { name: "Show strategies" }));

    screen.getByRole("button", { name: "Hide strategies" });
    screen.getByRole("button", { name: "Show studio" });

    fireEvent.click(screen.getByRole("button", { name: "Show studio" }));

    screen.getByRole("button", { name: "Show strategies" });
    vi.unstubAllGlobals();
  });
});

describe("the studio's sections", () => {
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

  it("says what is in a section on its tile, and opens it", () => {
    const onChange = vi.fn();
    const research = { ...section("research"), detail: "2 sources" };
    render(
      <StudioTabs sections={[research]} current={null} onChange={onChange} />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /research.*2 sources/ })
    );

    expect(onChange).toHaveBeenCalledWith("research");
  });
});

describe("the studio's three tabs", () => {
  const section = (id: string, isTab = false) => ({
    id,
    label: id,
    icon: PiListChecks,
    tint: "",
    isTab,
    content: <p>content of {id}</p>,
  });
  const sections = [section("rules"), section("Stocks", true)];

  it("keeps a tab beside the overview, and the rest as lines in it", () => {
    const onChange = vi.fn();
    render(
      <StudioTabs sections={sections} current={null} onChange={onChange} />
    );

    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent(
      "Overview"
    );
    expect(screen.queryByRole("tab", { name: "rules" })).toBeNull();
    screen.getByRole("button", { name: "rules" });

    fireEvent.click(screen.getByRole("tab", { name: "Stocks" }));
    expect(onChange).toHaveBeenCalledWith("Stocks");
  });

  it("shows a tab's own content, without the overview's lines", () => {
    render(
      <StudioTabs sections={sections} current="Stocks" onChange={vi.fn()} />
    );

    expect(screen.getByText("content of Stocks")).toBeVisible();
    expect(screen.queryByRole("button", { name: "rules" })).toBeNull();
  });
});

describe("shutting a side of the workspace", () => {
  it.each(["strategies", "studio"])("hides the %s and brings it back", name => {
    render(<NotebookLayout chat={null} studio={null} />);

    fireEvent.click(screen.getByRole("button", { name: `Hide ${name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Show ${name}` }));

    expect(
      screen.getByRole("button", { name: `Hide ${name}` })
    ).toBeInTheDocument();
  });

  it("keeps the list shut on the next strategy once it has been shut", () => {
    const { unmount } = render(<NotebookLayout chat={null} studio={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Hide strategies" }));
    unmount();

    render(<NotebookLayout chat={null} studio={null} />);

    fireEvent.click(screen.getByRole("button", { name: "Show strategies" }));
  });
});

describe("the list of strategies", () => {
  it("links to each one, with its status", () => {
    render(
      <StrategyListProvider
        strategies={[{ id: "s1", name: "Robotics", status: "draft" }]}
      >
        <NotebookLayout chat={null} studio={null} />
      </StrategyListProvider>
    );

    const link = screen.getByRole("link", { name: /Robotics/ });

    expect(link).toHaveAttribute("href", "/strategies/s1");
    screen.getByRole("img", { name: "Draft" });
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
