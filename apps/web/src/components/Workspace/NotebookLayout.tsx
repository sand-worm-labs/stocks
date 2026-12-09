"use client";

import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { PiSidebarSimple } from "react-icons/pi";

import { useMediaQuery } from "@/hooks/use-media-query";
import { useStoredNumber } from "@/hooks/use-stored-number";
import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { cn } from "@/lib/utils";

import { RailContext } from "./RailContext";
import { ResizeHandle } from "./ResizeHandle";

type PanelId = "sources" | "chat" | "studio";

const LABEL: Record<PanelId, string> = {
  sources: "Sources",
  chat: "Chat",
  studio: "Studio",
};

const PANEL = "flex min-h-0 min-w-0 flex-col print:overflow-visible";
// All three panels are cards, so the conversation has edges of its own
const CARD = "bg-block-surface overflow-hidden rounded-3xl";
const HEADER =
  "flex h-14 flex-none items-center justify-between gap-2 px-5 text-base print:hidden";
const HEADER_BUTTON =
  "text-ink-200 hover:text-ink-100 hover:bg-hover-bg -mr-2 flex size-9 flex-none items-center justify-center rounded-full transition-colors max-lg:hidden";

// The narrowest a side can be dragged, in pixels
const SIDE_MIN = 224;
// In shares, so the conversation stays the widest at every width
const SIDE = "minmax(14rem,1fr)";
// Written as a track like the open ones (a length and a share), so the browser can ease a column between open and shut
const SHUT = "minmax(3.5rem,0fr)";
const MIDDLE = "minmax(22rem,1.85fr)";
// The studio when something is open in it and needs the width to be read
const ROOMY = "minmax(0,1.6fr)";
// The gap between two panels, which is also where they are dragged from
const GAP = "1rem";
const RAIL =
  "flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto pb-3 max-lg:hidden print:hidden";

// Narrower than this, the conversation and both sides don't fit, so only one side is open at a time
const CRAMPED = "(max-width: 1279px)";

// A width the person dragged to. It gives way, down to the minimum, when the window can't fit it.
const toDraggedColumn = (width: number) => `minmax(14rem,${width}px)`;

type Studio = {
  // Told by what is in the studio whether it needs room: a list of tiles doesn't, a report does
  setNeedsRoom: (needsRoom: boolean) => void;
  // The place in the panel's header for what is open, which stays put while it is scrolled
  headerSlot: HTMLElement | null;
};

// Sent on the window when something outside the studio has opened one of its sections
export const SHOW_STUDIO_EVENT = "stocks:show-studio";

const StudioContext = createContext<Studio>({
  setNeedsRoom: () => {},
  headerSlot: null,
});
export const useStudio = () => useContext(StudioContext);

type NotebookLayoutProps = {
  // The row under the app's header: what is open, and the one thing to do next
  title?: ReactNode;
  sources?: ReactNode;
  // Brings its own header and scrolls itself
  chat: ReactNode;
  studio: ReactNode;
  // True while there is nothing in the studio worth showing yet. It stays a strip until this turns false, and then slides open.
  isStudioWaiting?: boolean;
};

// A panel's name and the button that shuts it to a strip, or opens it again
function PanelHeader({
  id,
  isShut,
  onToggle,
  onSlot,
}: {
  id: PanelId;
  isShut: boolean;
  onToggle: () => void;
  // Takes the name's place once something is put in it
  onSlot?: (slot: HTMLElement | null) => void;
}) {
  const name = LABEL[id].toLowerCase();

  return (
    <div className={cn(HEADER, isShut && "lg:justify-center lg:px-0")}>
      {id === "studio" && (
        <div
          ref={onSlot}
          className={cn("peer min-w-0 empty:hidden", isShut && "lg:hidden")}
        />
      )}
      <h2
        className={cn(
          id === "studio" && "hidden peer-empty:block",
          isShut && "lg:!hidden"
        )}
      >
        {LABEL[id]}
      </h2>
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
  isStudioWaiting = false,
}: NotebookLayoutProps) {
  const [tab, setTab] = useState<PanelId>("studio");
  // Three panels at once is a lot to take in, so the sources start as a strip and the person opens them when they want them
  const [isSourcesShut, setSourcesShut] = useState(true);
  const [isStudioShut, setStudioShut] = useState(isStudioWaiting);
  const isCramped = useMediaQuery(CRAMPED);

  // Opening one side where there is room for only one shuts the other
  const openSources = () => {
    setSourcesShut(false);
    if (isCramped) setStudioShut(true);
  };
  const openStudio = () => {
    setStudioShut(false);
    if (isCramped) setSourcesShut(true);
  };

  // What was waited for has been made: the studio slides open
  const [wasWaiting, setWasWaiting] = useState(isStudioWaiting);
  if (isStudioWaiting !== wasWaiting) {
    setWasWaiting(isStudioWaiting);
    if (!isStudioWaiting) openStudio();
  }
  // The window has narrowed with both sides open: the sources give way, as the studio holds what was made
  if (isCramped && !isSourcesShut && !isStudioShut) setSourcesShut(true);
  const [needsRoom, setNeedsRoom] = useState(true);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const [sourcesRail, setSourcesRail] = useState<HTMLElement | null>(null);
  const [studioRail, setStudioRail] = useState<HTMLElement | null>(null);
  const [sourcesWidth, setSourcesWidth] = useStoredNumber(
    "stocks:sources-width"
  );
  const [studioWidth, setStudioWidth] = useStoredNumber("stocks:studio-width");
  const sourcesRailContext = useMemo(
    () => ({
      slot: sourcesRail,
      show: () => {
        setSourcesShut(false);
        if (isCramped) setStudioShut(true);
      },
    }),
    [sourcesRail, isCramped]
  );
  const studioRailContext = useMemo(
    () => ({
      slot: studioRail,
      show: () => {
        setStudioShut(false);
        if (isCramped) setSourcesShut(true);
      },
    }),
    [studioRail, isCramped]
  );
  const studioContext = useMemo(
    () => ({ setNeedsRoom, headerSlot }),
    [headerSlot]
  );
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

  // The same for the studio: its tab on a phone, and open again if it was shut
  useEffect(() => {
    const showStudio = () => {
      setTab("studio");
      setStudioShut(false);
      if (isCramped) setSourcesShut(true);
    };
    window.addEventListener(SHOW_STUDIO_EVENT, showStudio);
    return () => window.removeEventListener(SHOW_STUDIO_EVENT, showStudio);
  }, [isCramped]);

  const getStudioColumn = () => {
    if (isStudioShut) return SHUT;
    if (studioWidth) return toDraggedColumn(studioWidth);
    return needsRoom ? ROOMY : SIDE;
  };
  const getSourcesColumn = () => {
    if (isSourcesShut) return SHUT;
    return sourcesWidth ? toDraggedColumn(sourcesWidth) : SIDE;
  };
  const left = hasSources ? [getSourcesColumn(), GAP] : [];
  const columns = [...left, MIDDLE, GAP, getStudioColumn()].join(" ");
  // On a phone the tab says which panel is there
  const getPanelClass = (id: PanelId) =>
    cn(PANEL, tab !== id && "max-lg:hidden");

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
        className={cn(
          "grid min-h-0 flex-1 grid-cols-1 grid-rows-1 gap-4 lg:grid-cols-[var(--columns)] lg:gap-0 print:block",
          // A panel eases open or shut, but follows the pointer exactly while it is being dragged
          "in-data-dragging:transition-none motion-reduce:transition-none lg:transition-[grid-template-columns] lg:duration-300 lg:ease-in-out"
        )}
      >
        {hasSources && (
          <section
            aria-label="Sources"
            className={cn(getPanelClass("sources"), CARD, "print:hidden")}
          >
            <PanelHeader
              id="sources"
              isShut={isSourcesShut}
              onToggle={() =>
                isSourcesShut ? openSources() : setSourcesShut(true)
              }
            />
            {isSourcesShut && <div ref={setSourcesRail} className={RAIL} />}
            <div
              className={cn(
                "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3",
                isSourcesShut && "lg:hidden"
              )}
            >
              <RailContext value={sourcesRailContext}>{sources}</RailContext>
            </div>
          </section>
        )}
        {hasSources && (
          <ResizeHandle
            side="left"
            label="Resize sources"
            min={SIDE_MIN}
            isDisabled={isSourcesShut}
            onResize={setSourcesWidth}
          />
        )}

        <section
          aria-label="Chat"
          className={cn(getPanelClass("chat"), CARD, "print:hidden")}
        >
          {chat}
        </section>

        <ResizeHandle
          side="right"
          label="Resize studio"
          min={SIDE_MIN}
          isDisabled={isStudioShut}
          onResize={setStudioWidth}
        />

        <section
          aria-label="Studio"
          className={cn(getPanelClass("studio"), CARD, "print:!flex")}
        >
          <PanelHeader
            id="studio"
            isShut={isStudioShut}
            onToggle={() => (isStudioShut ? openStudio() : setStudioShut(true))}
            onSlot={setHeaderSlot}
          />
          {isStudioShut && <div ref={setStudioRail} className={RAIL} />}
          {/* Nothing in here sits under the app's header, so what sticks, sticks to the top of the panel */}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 [--shell-top:0px] print:overflow-visible",
              isStudioShut && "lg:hidden"
            )}
          >
            <RailContext value={studioRailContext}>
              <StudioContext value={studioContext}>{studio}</StudioContext>
            </RailContext>
          </div>
        </section>
      </div>
    </div>
  );
}
