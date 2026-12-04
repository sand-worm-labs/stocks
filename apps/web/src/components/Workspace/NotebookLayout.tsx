"use client";

import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { PiSidebarSimple } from "react-icons/pi";

import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { cn } from "@/lib/utils";

type PanelId = "sources" | "chat" | "studio";

const LABEL: Record<PanelId, string> = {
  sources: "Sources",
  chat: "Chat",
  studio: "Studio",
};

const PANEL = "flex min-h-0 min-w-0 flex-col print:overflow-visible";
// The sides are cards; the conversation sits on the page itself
const CARD = "bg-block-surface overflow-hidden rounded-3xl";
const HEADER =
  "flex h-14 flex-none items-center justify-between gap-2 px-5 text-base print:hidden";
const HEADER_BUTTON =
  "text-ink-200 hover:text-ink-100 hover:bg-hover-bg -mr-2 flex size-9 flex-none items-center justify-center rounded-full transition-colors max-lg:hidden";

// In shares, so the conversation stays the widest at every width
const SIDE = "minmax(14rem,1fr)";
const SHUT = "3.5rem";
const MIDDLE = "minmax(0,1.85fr)";
// The studio when something is open in it and needs the width to be read
const ROOMY = "minmax(0,1.6fr)";

// Told by what is in the studio whether it needs room: a list of tiles doesn't, a report does
export const StudioRoomContext = createContext<(needsRoom: boolean) => void>(
  () => {}
);
export const useStudioRoom = () => useContext(StudioRoomContext);

type NotebookLayoutProps = {
  // The row under the app's header: what is open, and the one thing to do next
  title?: ReactNode;
  sources?: ReactNode;
  // Brings its own header and scrolls itself
  chat: ReactNode;
  studio: ReactNode;
};

// A panel's name and the button that shuts it to a strip, or opens it again
function PanelHeader({
  id,
  isShut,
  onToggle,
}: {
  id: PanelId;
  isShut: boolean;
  onToggle: () => void;
}) {
  const name = LABEL[id].toLowerCase();

  return (
    <div className={cn(HEADER, isShut && "lg:justify-center lg:px-0")}>
      <h2 className={cn(isShut && "lg:hidden")}>{LABEL[id]}</h2>
      <button
        type="button"
        aria-label={isShut ? `Show ${name}` : `Hide ${name}`}
        aria-expanded={!isShut}
        onClick={onToggle}
        className={cn(HEADER_BUTTON, isShut && "mr-0")}
      >
        <PiSidebarSimple
          aria-hidden="true"
          size={19}
          className={cn(id === "studio" && "-scale-x-100")}
        />
      </button>
    </div>
  );
}

// The workspace everything about a strategy is done in: what it rests on, the conversation, and what has been made, side by side. Below
// the width where the three fit, one at a time behind tabs. Each scrolls on its own, and the page itself doesn't.
export function NotebookLayout({
  title,
  sources,
  chat,
  studio,
}: NotebookLayoutProps) {
  const [tab, setTab] = useState<PanelId>("studio");
  const [isSourcesShut, setSourcesShut] = useState(false);
  const [isStudioShut, setStudioShut] = useState(false);
  const [needsRoom, setNeedsRoom] = useState(true);
  const hasSources = Boolean(sources);
  const tabs: PanelId[] = hasSources
    ? ["sources", "chat", "studio"]
    : ["chat", "studio"];

  // A button anywhere that asks the agent something takes the person to where the answer will be
  useEffect(() => {
    const showChat = () => setTab("chat");
    window.addEventListener(ASK_AGENT_EVENT, showChat);
    return () => window.removeEventListener(ASK_AGENT_EVENT, showChat);
  }, []);

  const studioColumn = () => {
    if (isStudioShut) return SHUT;
    return needsRoom ? ROOMY : SIDE;
  };
  const sourcesColumn = isSourcesShut ? SHUT : SIDE;
  const columns = [hasSources && sourcesColumn, MIDDLE, studioColumn()]
    .filter(Boolean)
    .join(" ");
  // On a phone the tab says which panel is there
  const shown = (id: PanelId) => cn(PANEL, tab !== id && "max-lg:hidden");

  return (
    <div
      data-workspace
      data-phone-tabs
      className="flex h-[calc(100dvh-4.75rem)] min-h-[28rem] flex-col gap-2 print:h-auto"
    >
      {title && <div className="flex-none px-3 py-2 print:hidden">{title}</div>}

      <div
        role="tablist"
        aria-label="Workspace"
        className="bg-block-surface flex flex-none gap-1 rounded-full p-1 lg:hidden print:hidden"
      >
        {tabs.map(id => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "min-h-9 flex-1 rounded-full text-[13px] font-medium transition-colors",
              tab === id ? "bg-hover-bg dark:bg-white/10" : "text-ink-400"
            )}
          >
            {LABEL[id]}
          </button>
        ))}
      </div>

      <div
        style={{ "--columns": columns } as CSSProperties}
        className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 gap-4 lg:grid-cols-[var(--columns)] print:block"
      >
        {hasSources && (
          <section
            aria-label="Sources"
            className={cn(shown("sources"), CARD, "print:hidden")}
          >
            <PanelHeader
              id="sources"
              isShut={isSourcesShut}
              onToggle={() => setSourcesShut(shut => !shut)}
            />
            <div
              className={cn(
                "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3",
                isSourcesShut && "lg:hidden"
              )}
            >
              {sources}
            </div>
          </section>
        )}

        <section
          aria-label="Chat"
          className={cn(shown("chat"), "print:hidden")}
        >
          {chat}
        </section>

        <section
          aria-label="Studio"
          className={cn(shown("studio"), CARD, "print:!flex")}
        >
          <PanelHeader
            id="studio"
            isShut={isStudioShut}
            onToggle={() => setStudioShut(shut => !shut)}
          />
          {/* Nothing in here sits under the app's header, so what sticks, sticks to the top of the panel */}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 [--shell-top:0px] print:overflow-visible",
              isStudioShut && "lg:hidden"
            )}
          >
            <StudioRoomContext value={setNeedsRoom}>{studio}</StudioRoomContext>
          </div>
        </section>
      </div>
    </div>
  );
}
